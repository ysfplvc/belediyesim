/**
 * ============================================================
 * 5. 4x LARGER LIVING TURKISH CITY, INSTANCED PROPS &
 *    LARGE AUTOMATED GATED LANDFILL (80m x 72m)
 * ============================================================
 */
function buildCity() {
    detailShadowMeshes = [];
    foliageShadowMeshes = [];
    lampLightDefs.length = 0;
    lampLightPool.length = 0;
    const regDetailShadow = m => {
        if (m) {
            m.castShadow = true;
            detailShadowMeshes.push(m);
        }
        return m;
    };
    const regFoliageShadow = m => {
        if (m) {
            m.castShadow = true;
            foliageShadowMeshes.push(m);
        }
        return m;
    };
    // 1. Sculpted 3D Outer Terrain split cleanly around the x=-48 recessed stream channel (1 DC!)
    const makeTerrainHalf = (x0, x1, segsX) => {
        const w = x1 - x0;
        const cx = (x0 + x1) * 0.5;
        const g = new THREE.PlaneGeometry(w, 520, segsX, 120);
        g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position, uv = g.attributes.uv;
        // Dokum sahasinin kendi zemini var: ag cizgileri saha duvarlarina oturtulur, icerideki cim kesilip cikarilir
        const L = LANDFILL_BOUNDS;
        const snap = (v, start, cell, edges) => {
            for (const e of edges) if (Math.round((e - start) / cell) === Math.round((v - start) / cell)) return e;
            return v;
        };
        for (let i = 0; i < pos.count; i++) {
            const gx = snap(pos.getX(i) + cx, x0, w / segsX, x1 > L.maxX ? [L.minX, L.maxX] : []);
            const gz = snap(pos.getZ(i), -260, 520 / 120, x1 > L.maxX ? [L.minZ, L.maxZ] : []);
            pos.setX(i, gx);
            pos.setZ(i, gz);
            uv.setXY(i, (gx - x0) / w, 0.5 - gz / 520);
            pos.setY(i, typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(gx, gz, false) : 0);
        }
        g.computeVertexNormals();
        const keep = [], ix = g.index.array;
        for (let i = 0; i < ix.length; i += 3) {
            const mx = (pos.getX(ix[i]) + pos.getX(ix[i + 1]) + pos.getX(ix[i + 2])) / 3;
            const mz = (pos.getZ(ix[i]) + pos.getZ(ix[i + 1]) + pos.getZ(ix[i + 2])) / 3;
            if (mx > L.minX && mx < L.maxX && mz > L.minZ && mz < L.maxZ) continue;
            keep.push(ix[i], ix[i + 1], ix[i + 2]);
        }
        g.setIndex(keep);
        return g;
    };
    const groundGeo = _mergeLocalGeos([
        makeTerrainHalf(-260, -54.0, 48),
        makeTerrainHalf(-42.0, 280, 76)
    ]);
    const ground = new THREE.Mesh(
        groundGeo,
        new THREE.MeshStandardMaterial({
            map: Tex.grass, bumpMap: Tex.grassBump, bumpScale: 0.10, roughness: 0.96, metalness: 0.0
        })
    );
    ground.receiveShadow = true;
    groundMeshRef = ground;
    registerSnowMaterial(ground.material, {
        label: 'groundMeshRef (Dış Arazi Çimi → Sculpted 3D Kar)',
        snowMap: Tex.snowGround, snowBumpMap: Tex.snowBump, snowBumpScale: 0.36,
        snowRoughnessMap: Tex.snowRough, snowColor: 0xdbe6f1, snowBlend: 0.65, snowRoughness: 1.0,
        snowEnvMapIntensity: 0.55
    });
    scene.add(ground);

    const roadCoordsX = [-96, 0, 48, 96]; // x = -48 artik DEREDIR!
    const roadCoordsZ = [-96, 0, 48, 96]; // z = -48 artik TREN YOLU KORIDORUDUR!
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
    lfRoadMatRef = lfRoadMat;

    const interMat = new THREE.MeshStandardMaterial({
        map: Tex.interAsphalt,
        bumpMap: Tex.roadBump, bumpScale: 0.025, roughness: 0.90, metalness: 0.05,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
    interMatRef = interMat;

    Tex.sidewalk.repeat.set(10, 10);
    Tex.sidewalkBump.repeat.set(10, 10);
    Tex.sidewalkRough.repeat.set(10, 10);
    const sidewalkMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.sidewalk,
        bumpMap: Tex.sidewalkBump, bumpScale: 0.04,
        roughnessMap: Tex.sidewalkRough, roughness: 1.0
    }), { label: 'sidewalkMat (Kaldırımlar)', snowColor: 0xe2ecf5, snowBlend: 0.72, snowRoughness: 0.92 });
    const curbStoneMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.curb, bumpMap: Tex.sidewalkBump, bumpScale: 0.03, roughness: 0.88
    }), { label: 'curbStoneMat (Bordürler)', snowColor: 0xdbe6f0, snowBlend: 0.65, snowRoughness: 0.92 });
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

    // Main double-lane roads merged into 1 single draw call (10 -> 1 DC, identical UVs & heights!)
    const roadParts = [];
    roadCoordsX.forEach(cx => {
        const gNS = nsRoadGeo.clone();
        gNS.translate(cx, 0.032, 0);
        roadParts.push(gNS);
    });
    roadCoordsZ.forEach(cz => {
        const gEW = ewRoadGeo.clone();
        gEW.translate(0, 0.036, cz);
        roadParts.push(gEW);
    });
    nsRoadGeo.dispose();
    ewRoadGeo.dispose();
    const mergedRoads = new THREE.Mesh(_mergeLocalGeos(roadParts), roadMat);
    mergedRoads.receiveShadow = true;
    scene.add(mergedRoads);

    // Intersections (y=0.042) & Instanced Zebra Crosswalks (y=0.052) — 1 draw call for all 400 stripes!
    const interGeo = new THREE.PlaneGeometry(roadW + 0.12, roadW + 0.12);
    interGeo.rotateX(-Math.PI / 2);
    const zebraGeo = new THREE.PlaneGeometry(2.4, 0.72);
    zebraGeo.rotateX(-Math.PI / 2);
    const zebraMat = new THREE.MeshStandardMaterial({
        color: 0x9aa09c, roughness: 0.94, metalness: 0.0, envMapIntensity: 0.32,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
    const zebraTransforms = [];
    const interTransforms = [];
    const _zDummy = new THREE.Object3D();
    roadCoordsX.forEach(x => {
        roadCoordsZ.forEach(z => {
            interTransforms.push({ x, z });

            for (let s = -4.2; s <= 4.2; s += 2.1) {
                if (z > -96) zebraTransforms.push({ x: x + s, z: z - 6.8, ry: 0 });
                if (z <  96) zebraTransforms.push({ x: x + s, z: z + 6.8, ry: 0 });
                if (x > -96) zebraTransforms.push({ x: x - 6.8, z: z + s, ry: Math.PI / 2 });
                if (x <  96) zebraTransforms.push({ x: x + 6.8, z: z + s, ry: Math.PI / 2 });
            }
        });
    });
    if (zebraTransforms.length > 0) {
        const zebraIM = new THREE.InstancedMesh(zebraGeo, zebraMat, zebraTransforms.length);
        zebraIM.receiveShadow = true;
        zebraTransforms.forEach((zt, i) => {
            _zDummy.position.set(zt.x, 0.052, zt.z);
            _zDummy.rotation.set(0, zt.ry, 0);
            _zDummy.scale.set(1, 1, 1);
            _zDummy.updateMatrix();
            zebraIM.setMatrixAt(i, _zDummy.matrix);
        });
        zebraIM.instanceMatrix.needsUpdate = true;
        scene.add(zebraIM);
    }
    if (interTransforms.length > 0) {
        const interIM = new THREE.InstancedMesh(interGeo, interMat, interTransforms.length);
        interIM.receiveShadow = true;
        interTransforms.forEach((it, i) => {
            _zDummy.position.set(it.x, 0.042, it.z);
            _zDummy.rotation.set(0, 0, 0);
            _zDummy.scale.set(1, 1, 1);
            _zDummy.updateMatrix();
            interIM.setMatrixAt(i, _zDummy.matrix);
        });
        interIM.instanceMatrix.needsUpdate = true;
        scene.add(interIM);
    }

    // Outer perimeter concrete curb walls merged into 1 draw call (split around stream, landfill gate & rail exit)
    const outerCurbParts = [
        (() => { const g = new THREE.BoxGeometry(0.45, 0.28, 204.6); g.translate(-102.2, 0.14, 0); return g; })(),
        // North (-102.2) split around x=-48 bridge
        (() => { const g = new THREE.BoxGeometry(48.0, 0.28, 0.45); g.translate(-78.2, 0.14, -102.2); return g; })(),
        (() => { const g = new THREE.BoxGeometry(144.2, 0.28, 0.45); g.translate(30.1, 0.14, -102.2); return g; })(),
        // South (+102.2) split around x=-48 bridge
        (() => { const g = new THREE.BoxGeometry(48.0, 0.28, 0.45); g.translate(-78.2, 0.14, 102.2); return g; })(),
        (() => { const g = new THREE.BoxGeometry(144.2, 0.28, 0.45); g.translate(30.1, 0.14, 102.2); return g; })(),
        // East (+102.2) split around z=-96 Landfill gate & z=-48 Rail corridor
        (() => { const g = new THREE.BoxGeometry(0.45, 0.28, 36.0); g.translate(102.2, 0.14, -72.0); return g; })(),
        (() => { const g = new THREE.BoxGeometry(0.45, 0.28, 144.4); g.translate(102.2, 0.14, 30.2); return g; })()
    ];
    const outerCurbMesh = new THREE.Mesh(_mergeLocalGeos(outerCurbParts), curbStoneMat);
    outerCurbMesh.castShadow = true;
    outerCurbMesh.receiveShadow = true;
    scene.add(outerCurbMesh);

    // East Access Boulevard leading straight into Landfill Gate at (112, 0, -96)
    const lfRoadGeo = new THREE.PlaneGeometry(roadW, 20);
    lfRoadGeo.rotateX(-Math.PI / 2);
    lfRoadGeo.rotateY(Math.PI / 2);
    const landfillRoad = new THREE.Mesh(lfRoadGeo, lfRoadMat);
    landfillRoad.position.set(105, 0.038, -96);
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
            bumpScale: 0.14,
            roughnessMap: Tex.facadeRough,
            roughness: 1.0,
            metalness: 0.16,
            envMapIntensity: 1.55,
            emissive: 0xffd58a,
            emissiveMap: Tex.facadesNight[i],
            emissiveIntensity: 0.0
        });
        nightWindowMats.push(fm);
        return fm;
    });

    const parkGrassMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.parkGrass || Tex.grass,
        bumpMap: Tex.parkGrassBump || Tex.grassBump,
        bumpScale: 0.07,
        roughness: 0.94,
        metalness: 0.0
    }), {
        label: 'parkGrassMat (Park Çimleri → Kar)',
        snowMap: Tex.snowParkGrass, snowBumpMap: Tex.snowBump, snowBumpScale: 0.32,
        snowRoughnessMap: Tex.snowRough, snowColor: 0xdde8f2, snowBlend: 0.78, snowRoughness: 1.0,
        snowEnvMapIntensity: 0.55
    });
    if (typeof parkGrassMats !== 'undefined') parkGrassMats.push(parkGrassMat);

    const roofMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0x5c6066, bumpMap: Tex.roofGravel, bumpScale: 0.06, roughness: 0.94 }), {
        label: 'roofMat (Çatılar)', snowColor: 0xe6eff8, snowBlend: 0.78, snowRoughness: 0.92
    });
    const parapetMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0x7c7b77, roughness: 0.88 }), {
        label: 'parapetMat (Çatı Parapet & Korniş)', snowColor: 0xdce6f0, snowBlend: 0.58, snowRoughness: 0.90
    });
    const balconyMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0xc8ccd0, roughness: 0.82 }), {
        label: 'balconyMat (Balkon & Pencere Pervazı)', snowColor: 0xe4edf6, snowBlend: 0.62, snowRoughness: 0.88
    });
    const railingMat = new THREE.MeshStandardMaterial({ color: 0x2f3742, metalness: 0.72, roughness: 0.38 });
    const roofPropMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0x8b9094, metalness: 0.3, roughness: 0.65 }), {
        label: 'roofPropMat (Çatı Ekipmanları)', snowColor: 0xdce6f0, snowBlend: 0.45, snowRoughness: 0.80
    });
    const downspoutMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, metalness: 0.55, roughness: 0.45 });
    const awningMats = Tex.awnings.map((tex, ai) => registerSnowMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 }), {
        label: `awningMats[${ai}] (Dükkan Tenteleri → Karlı)`,
        snowMap: (Tex.awningsSnow && Tex.awningsSnow[ai]) ? Tex.awningsSnow[ai] : null,
        snowColor: 0xf4f8fc, snowBlend: 0.45, snowRoughness: 0.92
    }));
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
    const corniceTransforms = [];
    const sillTransforms = [];
    const lintelTransforms = [];
    const bldgFootprints = [];
    const shopSnowLips = [];
    const slabTransforms = [];
    const curbEdgeTransforms = [];
    const roofDeckTransforms = [];
    const parapetTransforms = [];
    const wTankTransforms = [];
    const acBoxTransforms = [];
    const solarTransforms = [];
    const pipeTransforms = [];
    const storeGlassTransforms = [];
    const balconySlabTransforms = [];
    const railingBoxTransforms = [];
    const facadeBuckets = facadeMats.map(() => []);
    snowContactLiftRefs = [];

    const curbEdgeGeoNS = new THREE.BoxGeometry(0.28, 0.26, 36.2);
    const curbEdgeGeoEW = new THREE.BoxGeometry(36.2, 0.26, 0.28);

    // Ozel bloklar (js/city-districts.js) ortak listeleri kullanir: ek cizim cagrisi olusturmaz
    const districtLists = {
        treePositions, bushPositions, benchPositions, roofDeckTransforms, parapetTransforms, corniceTransforms,
        sillTransforms, railingBoxTransforms, acBoxTransforms, bldgFootprints, parkGrassMat, extraRoofCaps: []
    };

    let shopIdx = 0;
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            slabTransforms.push({ x: bx, z: bz });
            curbEdgeTransforms.push(
                { x: bx, z: bz - 18.02, ry: 0 },
                { x: bx, z: bz + 18.02, ry: 0 },
                { x: bx - 18.02, z: bz, ry: Math.PI / 2 },
                { x: bx + 18.02, z: bz, ry: Math.PI / 2 }
            );

            // Municipal storm drain grates along asphalt road gutters (skip x=-48 stream & z=-48 rail)
            if (Math.abs((bx - 18.6) + 48) > 6.5) drainPositions.push({ x: bx - 18.6, z: bz - 9.0, rotY: 0 });
            if (Math.abs((bx + 18.6) + 48) > 6.5) drainPositions.push({ x: bx + 18.6, z: bz + 9.0, rotY: 0 });
            if (Math.abs((bz - 18.6) + 48) > 6.5) drainPositions.push({ x: bx + 8.0, z: bz - 18.6, rotY: Math.PI / 2 });
            if (Math.abs((bz + 18.6) + 48) > 6.5) drainPositions.push({ x: bx - 8.0, z: bz + 18.6, rotY: Math.PI / 2 });

            // Subtle weed/grass tufts tucked beside corners for street life
            grassTuftPositions.push(
                { x: bx - 16.8, y: 0.24, z: bz + 16.8, s: 0.72 },
                { x: bx + 16.9, y: 0.24, z: bz - 16.9, s: 0.68 }
            );

            // Make two central/opposite blocks lush Neighborhood Parks!
            const isPark = (bi === 1 && bj === 2) || (bi === 2 && bj === 1);
            const isFuel = (bi === 1 && bj === 3);  // (-24, 72) — AKARYAKIT Fuel Station!
            const isDepot = (bi === 2 && bj === 0); // (24, -72) — BELEDİYE Araç Park Alanı!
            const isSchool = (bi === 1 && bj === 0);   // (-24, -72) — OKUL
            const isPolice = (bi === 1 && bj === 1);   // (-24, -24) — POLİS MERKEZİ
            const isHospital = (bi === 3 && bj === 1); // (72, -24) — HASTANE
            const isSuburb = (bi === 0) || (bi === 3 && bj === 0); // müstakil evler
            if (isFuel) {
                buildFuelStation(bx, bz);
            } else if (isDepot) {
                buildMunicipalDepot(bx, bz);
            } else if (isSchool) {
                buildSchoolBlock(bx, bz, districtLists);
            } else if (isPolice) {
                buildPoliceBlock(bx, bz, districtLists);
            } else if (isHospital) {
                buildHospitalBlock(bx, bz, districtLists);
            } else if (isSuburb) {
                buildSuburbBlock(bx, bz, bi, bj, districtLists);
            } else if (isPark) {
                const parkGeo = new THREE.PlaneGeometry(30, 30, 16, 16);
                parkGeo.rotateX(-Math.PI / 2);
                const pkPos = parkGeo.attributes.position;
                for (let i = 0; i < pkPos.count; i++) {
                    const wx = bx + pkPos.getX(i);
                    const wz = bz + pkPos.getZ(i);
                    pkPos.setY(i, typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(wx, wz, false) : 0);
                }
                parkGeo.computeVertexNormals();
                const grassPad = new THREE.Mesh(parkGeo, parkGrassMat);
                grassPad.position.set(bx, 0.285, bz);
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
                    const tc = addCircleCollider(bx + ox, bz + oz, 0.65, 5, false, true); tc.kind = 'tree';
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
                    const fIdx = (bi * 3 + bj + si) % facadeMats.length;
                    facadeBuckets[fIdx].push({ x: fx, y: sp.h / 2 + 0.24, z: fz, w: sp.w, h: sp.h, d: sp.d });

                    // Instanced roof deck, parapet walls, rooftop props & rain downspout
                    roofDeckTransforms.push({ x: fx, y: sp.h + 0.30, z: fz, sx: sp.w - 0.1, sz: sp.d - 0.1 });
                    const pThick = 0.36;
                    parapetTransforms.push(
                        { x: fx, y: sp.h + 0.56, z: fz - sp.d / 2, sx: sp.w + 0.35, sz: pThick },
                        { x: fx, y: sp.h + 0.56, z: fz + sp.d / 2, sx: sp.w + 0.35, sz: pThick },
                        { x: fx - sp.w / 2, y: sp.h + 0.56, z: fz, sx: pThick, sz: sp.d + 0.35 },
                        { x: fx + sp.w / 2, y: sp.h + 0.56, z: fz, sx: pThick, sz: sp.d + 0.35 }
                    );
                    bldgFootprints.push({ x: fx, z: fz, w: sp.w, d: sp.d });
                    wTankTransforms.push({ x: fx - sp.w * 0.24, y: sp.h + 1.25, z: fz - sp.d * 0.2 });
                    acBoxTransforms.push({ x: fx + sp.w * 0.24, y: sp.h + 0.92, z: fz + sp.d * 0.2 });
                    if ((si + bj) % 2 === 0) {
                        solarTransforms.push({ x: fx + sp.w * 0.14, y: sp.h + 1.05, z: fz - sp.d * 0.22 });
                    }
                    pipeTransforms.push({
                        x: fx + (sp.ox > 0 ? sp.w / 2 - 0.12 : -sp.w / 2 + 0.12),
                        y: sp.h / 2 + 0.24,
                        z: fz + (sp.oz > 0 ? sp.d / 2 + 0.06 : -sp.d / 2 - 0.06),
                        sy: sp.h
                    });

                    // Ground-floor shop: instanced fascia/frame/glass + unique sign & striped awning
                    if ((si + bi) % 2 === 0) {
                        const sMat = shopSignMats[shopIdx % shopSignMats.length];
                        const awMat = awningMats[shopIdx % awningMats.length];
                        shopIdx++;
                        const dirZ = sp.oz > 0 ? 1 : -1;
                        const faceZ = fz + dirZ * (sp.d / 2 + 0.08);
                        railingBoxTransforms.push({ x: fx, y: 3.85, z: faceZ - dirZ * 0.02, sx: sp.w * 0.68, sy: 1.14, sz: 0.24 });
                        const sign = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.64, 1.0, 0.20), sMat);
                        sign.position.set(fx, 3.85, faceZ + dirZ * 0.03);
                        regDetailShadow(sign);
                        scene.add(sign);
                        shopSnowLips.push({ x: fx, y: 4.46, z: faceZ + dirZ * 0.02, w: sp.w * 0.68, d: 0.30 });
                        railingBoxTransforms.push({ x: fx, y: 1.62, z: faceZ - dirZ * 0.02, sx: sp.w * 0.78, sy: 2.75, sz: 0.16 });
                        storeGlassTransforms.push({ x: fx, y: 1.62, z: faceZ + dirZ * 0.04, sx: sp.w * 0.72 });
                        const awning = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.78, 0.10, 1.55), awMat);
                        awning.position.set(fx, 3.12, faceZ + dirZ * 0.70);
                        awning.rotation.x = dirZ * 0.34;
                        regDetailShadow(awning);
                        awning.receiveShadow = true;
                        scene.add(awning);
                    }

                    // Instanced Open-Railing Apartment Balconies (slab + posts + rails + balusters)
                    for (let by = 5.4; by < sp.h - 2.2; by += 3.6) {
                        const dirZ = sp.oz > 0 ? 1 : -1;
                        const balZ = fz + dirZ * (sp.d / 2 + 0.56);
                        balconySlabTransforms.push({ x: fx, y: by - 0.36, z: balZ });
                        const railZ = balZ + dirZ * 0.52;
                        railingBoxTransforms.push({ x: fx, y: by + 0.52, z: railZ, sx: 4.2, sy: 0.06, sz: 0.06 });
                        [-2.04, 2.04].forEach(rx => {
                            railingBoxTransforms.push(
                                { x: fx + rx, y: by + 0.52, z: balZ, sx: 0.06, sy: 0.06, sz: 1.06 },
                                { x: fx + rx, y: by + 0.08, z: railZ, sx: 0.06, sy: 0.88, sz: 0.06 }
                            );
                        });
                        for (let bxOff = -1.4; bxOff <= 1.41; bxOff += 0.7) {
                            railingBoxTransforms.push({ x: fx + bxOff, y: by + 0.08, z: railZ, sx: 0.035, sy: 0.84, sz: 0.035 });
                        }
                    }

                    // UV-exact 3D facade trim snapped directly to Tex.facades window rows/cols (zero slicing!)
                    const pxToWorldY = py => 0.24 + sp.h * (1.0 - py / 1024.0);
                    const uCols = [-0.3164, -0.0117, 0.2930];
                    const sillW_Z = sp.w * (128 / 512);
                    const sillW_X = sp.d * (128 / 512);
                    const linW_Z = sp.w * (116 / 512);
                    const linW_X = sp.d * (116 / 512);
                    for (let row = 0; row < 5; row++) {
                        const rowPy = 64 + row * 180;
                        // Floor cornice band (exactly on painted trim line at rowPy - 21)
                        corniceTransforms.push({ x: fx, y: pxToWorldY(rowPy - 21), z: fz, sx: sp.w + 0.24, sz: sp.d + 0.24 });
                        const sillY = pxToWorldY(rowPy + 113);
                        const lintelY = pxToWorldY(rowPy - 8);
                        uCols.forEach(uOff => {
                            // +Z and -Z faces (flip uOff on -Z to match BoxGeometry UV!)
                            [-1, 1].forEach(szDir => {
                                const wx = fx + (szDir > 0 ? uOff : -uOff) * sp.w;
                                const wz = fz + szDir * (sp.d / 2 + 0.08);
                                sillTransforms.push({ x: wx, y: sillY, z: wz, ry: 0, sx: sillW_Z });
                                lintelTransforms.push({ x: wx, y: lintelY, z: wz - szDir * 0.02, ry: 0, sx: linW_Z });
                            });
                            // +X and -X street-facing faces (flip uOff on +X to match BoxGeometry UV!)
                            [-1, 1].forEach(sxDir => {
                                const wx = fx + sxDir * (sp.w / 2 + 0.08);
                                const wz = fz + (sxDir > 0 ? -uOff : uOff) * sp.d;
                                sillTransforms.push({ x: wx, y: sillY, z: wz, ry: Math.PI / 2, sx: sillW_X });
                                lintelTransforms.push({ x: wx - sxDir * 0.02, y: lintelY, z: wz, ry: Math.PI / 2, sx: linW_X });
                            });
                        });
                    }
                    // Ground-floor stone plinth cornice line (py = 877)
                    corniceTransforms.push({ x: fx, y: pxToWorldY(877), z: fz, sx: sp.w + 0.22, sz: sp.d + 0.22 });

                    addAABBCollider(fx, fz, sp.w + 0.4, sp.d + 0.4, sp.h, true, true);
                });
            }

            // Street corner trees, lamps, bollards, trash baskets & pedestrian crosswalk signs
            [[-16.2, -16.2], [16.2, 16.2]].forEach(([ox, oz]) => {
                lampPositions.push({ x: bx + ox, z: bz + oz, rotY: ox < 0 ? 0 : Math.PI });
                const lc = addCircleCollider(bx + ox, bz + oz, 0.30, 6.5, false, true); lc.kind = 'lamp';
            });
            if (!isFuel && !isDepot) {
                treePositions.push({ x: bx - 16.2, z: bz + 15.8, s: 0.9 });
                const tc = addCircleCollider(bx - 16.2, bz + 15.8, 0.55, 5, false, true); tc.kind = 'tree';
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

    finishCityDistricts(districtLists);

    // 3. High-Detail Instanced Alpha-Cutout Vegetation, Ground Clutter & Street Props (60 FPS!)
    // Dense perimeter forest belt, bushes, grass tufts & mossy boulders around city & landfill edges
    for (let x = -126; x <= 204; x += 11) {
        if (Math.abs(x + 48) < 9.5) continue;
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
        if (Math.abs(z + 48.0) < 9.5) continue;
        if (Math.random() > 0.15) pinePositions.push({ x: -118 - Math.random() * 18, z: z + (Math.random() - 0.5) * 4, s: 1.15 + Math.random() * 0.55 });
        if (Math.random() > 0.25) treePositions.push({ x: -138 - Math.random() * 22, z: z + (Math.random() - 0.5) * 5, s: 1.3 + Math.random() * 0.6 });
        if (z > -50) {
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
        grassTuftPositions.push({ x, y: 0, z: -110.5, s: 1.1 }, { x, y: 0, z: -53.5, s: 1.1 });
        if (Math.random() > 0.4) rockPositions.push({ x: x + 2, y: 0, z: -110.5, s: 0.75 + Math.random() * 0.6 });
    }

    const dummy = new THREE.Object3D();

    const _bDummy = new THREE.Object3D();
    facadeBuckets.forEach((bucket, fIdx) => {
        if (!bucket.length) return;
        const geos = bucket.map(b => {
            const g = new THREE.BoxGeometry(b.w, b.h, b.d);
            g.translate(b.x, b.y, b.z);
            return g;
        });
        const mergedBldg = new THREE.Mesh(_mergeLocalGeos(geos), facadeMats[fIdx]);
        mergedBldg.castShadow = true;
        mergedBldg.receiveShadow = true;
        scene.add(mergedBldg);
    });
    if (slabTransforms.length > 0) {
        const slabIM = new THREE.InstancedMesh(new THREE.BoxGeometry(36, 0.24, 36), sidewalkMat, slabTransforms.length);
        slabIM.receiveShadow = true;
        slabTransforms.forEach((st, i) => {
            _bDummy.position.set(st.x, 0.12, st.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); slabIM.setMatrixAt(i, _bDummy.matrix);
        });
        slabIM.instanceMatrix.needsUpdate = true; scene.add(slabIM);
    }
    if (curbEdgeTransforms.length > 0) {
        const curbEdgeIM = new THREE.InstancedMesh(new THREE.BoxGeometry(36.2, 0.26, 0.28), curbStoneMat, curbEdgeTransforms.length);
        curbEdgeIM.receiveShadow = true;
        curbEdgeTransforms.forEach((ct, i) => {
            _bDummy.position.set(ct.x, 0.13, ct.z); _bDummy.rotation.set(0, ct.ry, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); curbEdgeIM.setMatrixAt(i, _bDummy.matrix);
        });
        curbEdgeIM.instanceMatrix.needsUpdate = true; scene.add(curbEdgeIM);
    }
    if (roofDeckTransforms.length > 0) {
        const roofDeckIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.20, 1), roofMat, roofDeckTransforms.length);
        roofDeckTransforms.forEach((rt, i) => {
            _bDummy.position.set(rt.x, rt.y, rt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(rt.sx, 1, rt.sz);
            _bDummy.updateMatrix(); roofDeckIM.setMatrixAt(i, _bDummy.matrix);
        });
        roofDeckIM.instanceMatrix.needsUpdate = true; scene.add(roofDeckIM);
    }
    if (parapetTransforms.length > 0) {
        const parapetIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.68, 1), parapetMat, parapetTransforms.length);
        regDetailShadow(parapetIM); parapetIM.receiveShadow = true;
        parapetTransforms.forEach((pt, i) => {
            _bDummy.position.set(pt.x, pt.y, pt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(pt.sx, 1, pt.sz);
            _bDummy.updateMatrix(); parapetIM.setMatrixAt(i, _bDummy.matrix);
        });
        parapetIM.instanceMatrix.needsUpdate = true; scene.add(parapetIM);
    }
    if (wTankTransforms.length > 0) {
        const wTankIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.85, 0.85, 1.7, 10), roofPropMat, wTankTransforms.length);
        wTankTransforms.forEach((wt, i) => {
            _bDummy.position.set(wt.x, wt.y, wt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); wTankIM.setMatrixAt(i, _bDummy.matrix);
        });
        wTankIM.instanceMatrix.needsUpdate = true; scene.add(wTankIM);
    }
    if (acBoxTransforms.length > 0) {
        const acBoxIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 0.95, 1.1), roofPropMat, acBoxTransforms.length);
        acBoxTransforms.forEach((at, i) => {
            _bDummy.position.set(at.x, at.y, at.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); acBoxIM.setMatrixAt(i, _bDummy.matrix);
        });
        acBoxIM.instanceMatrix.needsUpdate = true; scene.add(acBoxIM);
    }
    if (solarTransforms.length > 0) {
        const solarIM = new THREE.InstancedMesh(new THREE.BoxGeometry(2.6, 0.08, 1.5), solarMat, solarTransforms.length);
        solarTransforms.forEach((st, i) => {
            _bDummy.position.set(st.x, st.y, st.z); _bDummy.rotation.set(0.42, 0, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); solarIM.setMatrixAt(i, _bDummy.matrix);
        });
        solarIM.instanceMatrix.needsUpdate = true; scene.add(solarIM);
    }
    if (pipeTransforms.length > 0) {
        const pipeIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), downspoutMat, pipeTransforms.length);
        pipeTransforms.forEach((pt, i) => {
            _bDummy.position.set(pt.x, pt.y, pt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(1, pt.sy, 1);
            _bDummy.updateMatrix(); pipeIM.setMatrixAt(i, _bDummy.matrix);
        });
        pipeIM.instanceMatrix.needsUpdate = true; scene.add(pipeIM);
    }
    if (storeGlassTransforms.length > 0) {
        const storeGlassIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 2.45, 0.08), shopGlassMat, storeGlassTransforms.length);
        storeGlassTransforms.forEach((gt, i) => {
            _bDummy.position.set(gt.x, gt.y, gt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(gt.sx, 1, 1);
            _bDummy.updateMatrix(); storeGlassIM.setMatrixAt(i, _bDummy.matrix);
        });
        storeGlassIM.instanceMatrix.needsUpdate = true; scene.add(storeGlassIM);
    }
    if (balconySlabTransforms.length > 0) {
        const balconySlabIM = new THREE.InstancedMesh(new THREE.BoxGeometry(4.2, 0.16, 1.12), balconyMat, balconySlabTransforms.length);
        regDetailShadow(balconySlabIM);
        balconySlabTransforms.forEach((bt, i) => {
            _bDummy.position.set(bt.x, bt.y, bt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(1, 1, 1);
            _bDummy.updateMatrix(); balconySlabIM.setMatrixAt(i, _bDummy.matrix);
        });
        balconySlabIM.instanceMatrix.needsUpdate = true; scene.add(balconySlabIM);
    }
    if (railingBoxTransforms.length > 0) {
        const railingBoxIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), railingMat, railingBoxTransforms.length);
        railingBoxTransforms.forEach((rt, i) => {
            _bDummy.position.set(rt.x, rt.y, rt.z); _bDummy.rotation.set(0, 0, 0); _bDummy.scale.set(rt.sx, rt.sy, rt.sz);
            _bDummy.updateMatrix(); railingBoxIM.setMatrixAt(i, _bDummy.matrix);
        });
        railingBoxIM.instanceMatrix.needsUpdate = true; scene.add(railingBoxIM);
    }

    // 3A. Instanced 3D Building Facade Depth Trim (ONLY 3 draw calls for the ENTIRE 4x4 city!)
    if (corniceTransforms.length > 0) {
        const bldgCorniceIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), parapetMat, corniceTransforms.length);
        regDetailShadow(bldgCorniceIM); bldgCorniceIM.receiveShadow = true;
        corniceTransforms.forEach((ct, i) => {
            dummy.position.set(ct.x, ct.y, ct.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(ct.sx, 1, ct.sz);
            dummy.updateMatrix();
            bldgCorniceIM.setMatrixAt(i, dummy.matrix);
        });
        bldgCorniceIM.instanceMatrix.needsUpdate = true;
        scene.add(bldgCorniceIM);
    }
    if (sillTransforms.length > 0) {
        const bldgSillIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.16, 0.24), balconyMat, sillTransforms.length);
        regDetailShadow(bldgSillIM); bldgSillIM.receiveShadow = true;
        sillTransforms.forEach((st, i) => {
            dummy.position.set(st.x, st.y, st.z);
            dummy.rotation.set(0, st.ry, 0);
            dummy.scale.set(st.sx, 1, 1);
            dummy.updateMatrix();
            bldgSillIM.setMatrixAt(i, dummy.matrix);
        });
        bldgSillIM.instanceMatrix.needsUpdate = true;
        scene.add(bldgSillIM);
    }
    if (lintelTransforms.length > 0) {
        const bldgLintelIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 0.18), parapetMat, lintelTransforms.length);
        regDetailShadow(bldgLintelIM); bldgLintelIM.receiveShadow = true;
        lintelTransforms.forEach((lt, i) => {
            dummy.position.set(lt.x, lt.y, lt.z);
            dummy.rotation.set(0, lt.ry, 0);
            dummy.scale.set(lt.sx, 1, 1);
            dummy.updateMatrix();
            bldgLintelIM.setMatrixAt(i, dummy.matrix);
        });
        bldgLintelIM.instanceMatrix.needsUpdate = true;
        scene.add(bldgLintelIM);
    }
    // 3B. Soft Ground-Floor Building Contact AO Plinth Shadows (1 draw call, lifts cleanly above sidewalk snow!)
    if (bldgFootprints.length > 0) {
        const aoGeo = new THREE.PlaneGeometry(1, 1);
        aoGeo.rotateX(-Math.PI / 2);
        const bldgAOMat = new THREE.MeshBasicMaterial({
            map: Tex.contactShadow, transparent: true, opacity: 0.42, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const bldgAOIM = new THREE.InstancedMesh(aoGeo, bldgAOMat, bldgFootprints.length);
        bldgAOIM.renderOrder = 4;
        bldgFootprints.forEach((bp, i) => {
            dummy.position.set(bp.x, 0, bp.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(bp.w + 2.6, 1, bp.d + 2.6);
            dummy.updateMatrix();
            bldgAOIM.setMatrixAt(i, dummy.matrix);
        });
        bldgAOIM.instanceMatrix.needsUpdate = true;
        bldgAOIM.position.y = 0.252;
        scene.add(bldgAOIM);
        snowContactLiftRefs.push({ obj: bldgAOIM, dryY: 0.252, snowY: 0.338 });
    }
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

        const leafMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.leafCluster,
            alphaTest: 0.42,
            side: THREE.DoubleSide,
            roughness: 0.86,
            metalness: 0.0
        }), {
            label: 'leafMat (Geniş Yapraklı Ağaçlar → Karlı)',
            snowMap: Tex.leafSnow, snowColor: 0xf2f7fc, snowBlend: 0.65, snowRoughness: 0.94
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
        regDetailShadow(limbIM);
        regFoliageShadow(leafIM); leafIM.receiveShadow = true;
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
            const gy = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(p.x, p.z, false) : 0;
            const baseYaw = (i * 2.39996) % (Math.PI * 2);
            dummy.position.set(p.x, 1.8 * p.s + gy, p.z);
            dummy.rotation.set(0, baseYaw, (Math.sin(i * 3.1) * 0.04));
            dummy.scale.set(p.s, p.s, p.s);
            dummy.updateMatrix();
            trunkIM.setMatrixAt(i, dummy.matrix);

            for (let b = 0; b < limbsPerTree; b++) {
                const lYaw = baseYaw + (b / limbsPerTree) * Math.PI * 2 + 0.3;
                dummy.position.set(p.x, 2.75 * p.s + gy, p.z);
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
                dummy.position.set(p.x + rx * p.s, off.y * p.s + gy, p.z + rz * p.s);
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

        const pineMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.pineBranch,
            alphaTest: 0.36,
            side: THREE.DoubleSide,
            roughness: 0.88,
            metalness: 0.0
        }), {
            label: 'pineMat (Çam Ağaçları → Karlı)',
            snowMap: Tex.pineSnow, snowColor: 0xf2f7fc, snowBlend: 0.68, snowRoughness: 0.94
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
        regFoliageShadow(pBoughIM); pBoughIM.receiveShadow = true;
        pBoughIM.customDepthMaterial = pineDepthMat;

        let idxCursor = 0;
        pinePositions.forEach((p, i) => {
            const gy = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(p.x, p.z, false) : 0;
            const baseYaw = (i * 1.97) % (Math.PI * 2);
            dummy.position.set(p.x, 2.7 * p.s + gy, p.z);
            dummy.rotation.set(0, baseYaw, 0);
            dummy.scale.set(p.s, p.s, p.s);
            dummy.updateMatrix();
            pTrunkIM.setMatrixAt(i, dummy.matrix);

            const tintVar = ((i * 53) % 100) / 100;
            tiers.forEach((tr, ti) => {
                for (let b = 0; b < tr.n; b++) {
                    const yaw = baseYaw + ti * 0.58 + (b / tr.n) * Math.PI * 2;
                    dummy.position.set(p.x, tr.y * p.s + gy, p.z);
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
        const bushMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.bushCluster, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.90
        }), {
            label: 'bushMat (Çalılar → Karlı)',
            snowMap: Tex.bushSnow, snowColor: 0xf2f7fc, snowBlend: 0.65, snowRoughness: 0.94
        });
        const bushIM = new THREE.InstancedMesh(bushPlaneGeo, bushMat, bushPositions.length * 2);
        regFoliageShadow(bushIM); bushIM.receiveShadow = true;
        bushPositions.forEach((p, i) => {
            const gy = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(p.x, p.z, false) : 0;
            const yaw = (i * 1.37) % Math.PI;
            const sh = 0.85 + ((i * 29) % 100) * 0.0028;
            tmpTint.setRGB(sh * 0.98, sh, sh * 0.90);
            for (let k = 0; k < 2; k++) {
                dummy.position.set(p.x, p.y + gy, p.z);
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
        const gtMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.grassTuft, alphaTest: 0.38, side: THREE.DoubleSide, roughness: 0.92
        }), {
            label: 'gtMat (Yol Kenarı Ot Öbekleri → Karlı)',
            snowMap: Tex.grassTuftSnow, snowColor: 0xf2f7fc, snowBlend: 0.65, snowRoughness: 0.95
        });
        const gtIM = new THREE.InstancedMesh(gtGeo, gtMat, grassTuftPositions.length * 2);
        grassTuftPositions.forEach((p, i) => {
            const gy = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(p.x, p.z, false) : 0;
            const yaw = (i * 2.13) % Math.PI;
            const sh = 0.82 + ((i * 41) % 100) * 0.0032;
            tmpTint.setRGB(sh * 1.02, sh, sh * 0.86);
            for (let k = 0; k < 2; k++) {
                dummy.position.set(p.x, p.y + gy, p.z);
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
        const rMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
            map: Tex.mountainRock, bumpMap: Tex.mountainBump, bumpScale: 0.14,
            color: 0x8d8880, roughness: 0.94, metalness: 0.02
        }), {
            label: 'rMat (Kayalar)',
            snowColor: 0xdde7f0, snowBlend: 0.62, snowRoughness: 0.94
        });
        const rockIM = new THREE.InstancedMesh(rGeo, rMat, rockPositions.length);
        regDetailShadow(rockIM); rockIM.receiveShadow = true;
        rockPositions.forEach((p, i) => {
            const gy = typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(p.x, p.z, false) : 0;
            dummy.position.set(p.x, p.y + gy + 0.16 * p.s, p.z);
            dummy.rotation.set((i % 3) * 0.12, (i * 1.73) % (Math.PI * 2), (i % 2) * 0.1);
            dummy.scale.set(p.s * (1.0 + (i % 3) * 0.25), p.s * 0.72, p.s * (0.85 + (i % 2) * 0.3));
            dummy.updateMatrix();
            rockIM.setMatrixAt(i, dummy.matrix);
        });
        scene.add(rockIM);
    }

    // Instanced Street Furniture (Park Benches, Bollards, Trash Baskets, Pedestrian Signs!)
    if (benchPositions.length > 0) {
        const woodMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0x7c4f2b, roughness: 0.86 }), {
            label: 'woodMat (Park Bankları)', snowColor: 0xdce6f0, snowBlend: 0.50, snowRoughness: 0.92
        });
        const ironMat = new THREE.MeshStandardMaterial({ color: 0x262b33, metalness: 0.65, roughness: 0.45 });
        const seatIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.08, 0.50), woodMat, benchPositions.length);
        const backIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1.8, 0.42, 0.07), woodMat, benchPositions.length);
        const legIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.10, 0.44, 0.46), ironMat, benchPositions.length * 2);
        regDetailShadow(seatIM); regDetailShadow(backIM);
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
        regDetailShadow(bPostIM);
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
        regDetailShadow(tbIM);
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

    // Soft Ground Contact AO Shadows under City/Park Trees (1 draw call, lifts cleanly above sidewalk snow!)
    const cityTreeAOs = [];
    treePositions.concat(pinePositions).forEach(p => {
        if (Math.abs(p.x) < 100 && Math.abs(p.z) < 100) cityTreeAOs.push(p);
    });
    if (cityTreeAOs.length > 0) {
        const tAoGeo = new THREE.PlaneGeometry(3.8, 3.8);
        tAoGeo.rotateX(-Math.PI / 2);
        const tAoMat = new THREE.MeshBasicMaterial({
            map: Tex.contactShadow, transparent: true, opacity: 0.48, depthWrite: false,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
        });
        const treeAOIM = new THREE.InstancedMesh(tAoGeo, tAoMat, cityTreeAOs.length);
        treeAOIM.renderOrder = 4;
        cityTreeAOs.forEach((p, i) => {
            dummy.position.set(p.x, 0, p.z);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(p.s, 1, p.s);
            dummy.updateMatrix();
            treeAOIM.setMatrixAt(i, dummy.matrix);
        });
        treeAOIM.instanceMatrix.needsUpdate = true;
        treeAOIM.position.y = 0.256;
        scene.add(treeAOIM);
        snowContactLiftRefs.push({ obj: treeAOIM, dryY: 0.256, snowY: 0.340 });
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
    regDetailShadow(poleIM);
    regDetailShadow(armIM);
    lampPositions.forEach((p, i) => {
        const dir = p.rotY === 0 ? 1 : -1;
        dummy.position.set(p.x, 3.4, p.z); dummy.scale.set(1, 1, 1); dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        poleIM.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x + dir * 0.65, 6.72, p.z); dummy.updateMatrix();
        armIM.setMatrixAt(i, dummy.matrix);
        dummy.position.set(p.x + dir * 1.12, 6.60, p.z); dummy.updateMatrix();
        bulbIM.setMatrixAt(i, dummy.matrix);

        // Add selective real PointLights on major avenue lamps for gorgeous night performance!
        if (i % 4 === 0) {
            lampLightDefs.push({
                x: p.x + dir * 1.12, y: 6.2, z: p.z,
                color: 0xffd28e, dayInt: 0, duskInt: 0.90, nightInt: 2.1,
                distance: 26, decay: 1.8
            });
        }
    });
    scene.add(poleIM, armIM, bulbIM);

    // 4. LARGE AUTOMATED GATED LANDFILL (80m x 52m: X = 112..192, Z = -108..-56, Gate at z = -96)
    buildLargeLandfill(fencePostPositions, bulbMat);
    if (typeof StreamWorld !== 'undefined' && typeof StreamWorld.build === 'function') StreamWorld.build();
    if (typeof TrainWorld !== 'undefined' && typeof TrainWorld.build === 'function') TrainWorld.build();
    // 5. Winter Snow Blanket Layer & Curb Snow Banks (visible in Karlı mode, ready for Snow Plow!)
    buildSnowWorld(roadCoordsX, blockCenters, shopSnowLips, districtLists.extraRoofCaps);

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
    buildRoadLitter(roadCoordsX, roadCoordsZ);

    // 3-light dynamic nearest pool replaces 16 permanent PointLights (massive PBR heat reduction!)
    for (let li = 0; li < 3; li++) {
        const pl = new THREE.PointLight(0xffd28e, 0, 28, 1.7);
        pl.position.set(0, -50, 0);
        scene.add(pl);
        lampLightPool.push(pl);
    }

    // 6. Initialize Living City (16 AI Traffic Vehicles + 24 Pedestrians)
    if (typeof buildLivingCity === 'function') buildLivingCity(roadCoordsX, blockCenters);
}

function buildRoadLitter(roadCoordsX, roadCoordsZ) {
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
    const nearInterX = v => roadCoordsZ.some(r => Math.abs(v - r) < 8.5) || Math.abs(v + 48) < 8.5;
    const nearInterZ = v => roadCoordsX.some(r => Math.abs(v - r) < 8.5) || Math.abs(v + 48) < 8.5;

    roadCoordsX.forEach(rc => {
        // Place realistic curb-gutter clusters along BOTH sides of every N-S avenue
        for (let p = -94; p <= 94; p += 7.5) {
            if (nearInterX(p)) continue;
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
        }
    });
    roadCoordsZ.forEach(rc => {
        // Place curb-gutter clusters along every E-W avenue (skipping x=-48 stream & intersections)
        for (let p = -94; p <= 94; p += 7.5) {
            if (nearInterZ(p)) continue;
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
    const cForest = new THREE.Color(0x354d2f);
    const cMeadow = new THREE.Color(0x4c583e);
    const cCliff = new THREE.Color(0x4b5159);
    const cRock = new THREE.Color(0x70747b);
    const cSnow = new THREE.Color(0xe6eef6);
    const tmpCol = new THREE.Color();

    const ridgeNoise = (nx, nz, freq) => {
        const s = Math.sin(nx * freq + Math.cos(nz * freq * 0.78) * 1.4) * Math.cos(nz * freq * 0.92 - nx * freq * 0.35);
        const r = 1.0 - Math.abs(s);
        return r * r;
    };

    // Arazi agi 6.3 m aralikli: tunel agizlarinda en yakin iki sutun, dag tam portalin arkasindan yukselecek sekilde kaydirilir
    const cell = size / segs, colX = c => 32 - size / 2 + c * cell;
    const portalCols = {};
    [[TUNNEL_PORTAL_W, -1], [TUNNEL_PORTAL_E, 1]].forEach(([px, dir]) => {
        const c = Math.round((px + dir * 0.7 - colX(0)) / cell - dir * 0.25);
        portalCols[c] = px + dir * 0.7;
        portalCols[c + dir] = px + dir * 5.2;
    });

    for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i) + 32; // center roughly on city + landfill
        const z = pos.getZ(i);
        const snapX = portalCols[i % (segs + 1)];
        if (snapX !== undefined) {
            const k = Math.max(0, Math.min(1, (34 - Math.abs(z + 48.0)) / 16));
            x += (snapX - x) * k * k * (3 - 2 * k);
        }
        pos.setX(i, x);

        const dx = Math.max(0, -124 - x, x - 208);
        const dz = Math.max(0, -124 - z, z - 124);
        const distOut = Math.hypot(dx, dz);

        let h = -1.2;                       // sehir ve dokum sahasinin altinda gizli kalir
        if (distOut > 0.1) {
            const ramp = Math.min(1, distOut / 115);
            const smoothRamp = ramp * ramp * (3 - 2 * ramp);
            const r1 = ridgeNoise(x, z, 0.017);
            const r2 = ridgeNoise(x + 41, z - 27, 0.036);
            const r3 = ridgeNoise(x - 19, z + 63, 0.072);
            const valley = Math.sin(x * 0.012 - z * 0.014) * 0.5 + 0.5;
            h = smoothRamp * (12 + valley * 16 + r1 * 48 + r2 * 24 + r3 * 9);
        }
        // 1. Nehir vadisi (x = -48): kuzey ve guney ufkuna dogal V-vadi acikligi (duvara toslama biter!)
        const dStream = Math.abs(x + 48.0);
        const absZ = Math.abs(z);
        const passHalfW = 11.5 + Math.max(0, absZ - 102.0) * 0.22;
        const slopeW = 16.0 + Math.max(0, absZ - 102.0) * 0.20;
        if (dStream < passHalfW + slopeW) {
            const vT = Math.max(0, Math.min(1, (dStream - passHalfW) / slopeW));
            const vSmooth = vT * vT * (3 - 2 * vT);
            h = -3.8 * (1.0 - vSmooth) + h * vSmooth;
        }

        // 2. Tren yolu tunel koridoru (z = -48): acik hat duz, tunel arkasi gercek dagla tamamen ortulu!
        const dRail = Math.abs(z + 48.0);
        if (x > -205.0 && x < 275.0) {
            const behind = Math.max(TUNNEL_PORTAL_W - x, x - TUNNEL_PORTAL_E);   // portal yuzunun arkasindaki derinlik
            if (behind < 1.2) {
                if (dRail < 13.5) {
                    const rT = Math.max(0, Math.min(1, (dRail - 6.6) / 6.9));
                    const rSmooth = rT * rT * (3 - 2 * rT);
                    const flatH = dStream < 20.0 ? -3.8 : -0.35;      // dere yataginda arazi suyun altinda kalir
                    h = flatH * (1.0 - rSmooth) + h * rSmooth;
                }
            } else if (dRail < 22.0) {
                // Portal arkasinda gercek dag sirti en az 11m yukselir -> tunel tupu asla disari tasmaz
                const sideT = Math.max(0, Math.min(1, (dRail - 9.0) / 13.0));
                const sideSmooth = 1.0 - sideT * sideT * (3 - 2 * sideT);
                const wantH = 10.6 + Math.min(1.0, Math.max(0, behind - 5.0) / 12.0) * 9.7;
                if (h < wantH * sideSmooth) {
                    h = h * (1.0 - sideSmooth) + wantH * sideSmooth;
                }
            }
        }
        pos.setY(i, h);
    }

    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const snowColors = new Float32Array(pos.count * 3);
    const cWinFoothill = new THREE.Color(0xdce6f2);
    const cWinCliff = new THREE.Color(0x475363);
    const cWinRock = new THREE.Color(0x738192);
    const cWinPeak = new THREE.Color(0xf4f8fc);
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        const h = pos.getY(i);
        const slope = 1.0 - Math.max(0, norm.getY(i)); // 0 = flat, >0.23 = steep rock cliff!
        const snowNoise = Math.sin(x * 0.045 + z * 0.032) * 5.5 + Math.cos(x * 0.09 - z * 0.07) * 3.0;
        const snowLine = 36 + snowNoise;

        if (h < 1.5) {
            tmpCol.copy(cForest);
        } else if (slope > 0.23) {
            // Steep exposed dark granite/slate cliff faces with only light high-peak dusting
            tmpCol.copy(cCliff).lerp(cRock, Math.min(1, Math.max(0, (h - 24) / 42)) * 0.65);
            if (h > 58 && slope < 0.30) {
                tmpCol.lerp(cSnow, Math.min(0.42, (h - 58) / 28 * (0.30 - slope) / 0.07));
            }
        } else if (h > snowLine) {
            // Patchy alpine snow caps in upper ridges & gentler high bowls
            const sFrac = Math.min(1, (h - snowLine) / 14) * Math.min(1, Math.max(0.25, (0.23 - slope) / 0.08));
            tmpCol.copy(cRock).lerp(cSnow, sFrac);
        } else if (h < 18) {
            tmpCol.copy(cForest).lerp(cMeadow, Math.max(0, h / 18) * 0.72 + slope * 1.15);
        } else {
            tmpCol.copy(cMeadow).lerp(cRock, Math.min(1, (h - 18) / 24));
        }
        colors[i * 3] = tmpCol.r;
        colors[i * 3 + 1] = tmpCol.g;
        colors[i * 3 + 2] = tmpCol.b;

        // Winter sculpted vertex colors: exposed dark granite cliffs on steep slopes vs bright snowy bowls & peaks!
        if (slope > 0.21) {
            const cFrac = Math.min(1, (slope - 0.21) / 0.16);
            tmpCol.copy(cWinRock).lerp(cWinCliff, cFrac);
        } else if (h > 30) {
            tmpCol.copy(cWinFoothill).lerp(cWinPeak, Math.min(1, (h - 30) / 36));
        } else {
            tmpCol.copy(cWinFoothill).lerp(cWinPeak, Math.max(0, 0.45 - slope * 1.5));
        }
        snowColors[i * 3] = tmpCol.r;
        snowColors[i * 3 + 1] = tmpCol.g;
        snowColors[i * 3 + 2] = tmpCol.b;
    }
    const origColorAttr = new THREE.BufferAttribute(colors, 3);
    const snowColorAttr = new THREE.BufferAttribute(snowColors, 3);
    geo.setAttribute('color', origColorAttr);

    const mtnMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.mountainRock,
        bumpMap: Tex.mountainBump,
        bumpScale: 0.72,
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.02
    }), {
        label: 'mtnMat (Dağlar & Yamaçlar → Tam Karlı Kayalık)',
        snowMap: Tex.snowMountain, snowBumpMap: Tex.mountainBump, snowBumpScale: 0.92,
        snowRoughnessMap: Tex.snowRough, snowVertexColors: true,
        snowColor: 0xf4f8fc, snowBlend: 0.35, snowRoughness: 1.0
    });
    mtnMat.customProgramCacheKey = () => 'mountain_tunnel_cutout_v1';
    mtnMat.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMtnWPos;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMtnWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMtnWPos;')
            .replace(
                '#include <clipping_planes_fragment>',
                `#include <clipping_planes_fragment>
                if (vMtnWPos.x < -136.0 || vMtnWPos.x > 210.0) {
                    float _tdz = abs(vMtnWPos.z + 48.0);
                    if (_tdz < 2.40 && vMtnWPos.y < 4.90) {
                        float _ty = max(0.0, vMtnWPos.y - 2.65);
                        if ((_tdz * _tdz) / (2.40 * 2.40) + (_ty * _ty) / (2.23 * 2.23) < 1.0) discard;
                    }
                }`
            );
    };
    const mtnMesh = new THREE.Mesh(geo, mtnMat);
    mtnMesh.receiveShadow = true;
    mtnMesh.userData.origColorAttr = origColorAttr;
    mtnMesh.userData.snowColorAttr = snowColorAttr;
    mountainMeshRef = mtnMesh;
    scene.add(mtnMesh);

    // Kuzey ve guney nehir vadi acikliklarinin ufkunda katmanli uzak tepeler (1 birlesik DC)
    const farHillParts = [];
    const addFarRidge = (cx, cz, spanX, baseH, amp, seed) => {
        const g = new THREE.PlaneGeometry(spanX, 75, 28, 8);
        g.rotateX(-Math.PI / 2);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const lx = p.getX(i), lz = p.getZ(i);
            const u = 1.0 - Math.min(1.0, Math.abs(lx) / (spanX * 0.5));
            const v = 1.0 - Math.min(1.0, Math.abs(lz) / 37.5);
            const env = Math.sin(u * Math.PI * 0.5) * Math.sin(v * Math.PI * 0.5);
            const ridge = baseH + amp * (
                0.55 * Math.sin(lx * 0.028 + seed) +
                0.30 * Math.cos(lx * 0.062 - seed * 1.4) +
                0.15 * Math.sin(lx * 0.11 + lz * 0.05)
            );
            p.setXYZ(i, cx + lx, Math.max(-2.0, ridge * env - 1.5), cz + lz);
        }
        g.computeVertexNormals();
        farHillParts.push(g);
    };
    // Kuzey (-Z) ve Guney (+Z) nehir cikisinda 2 katmanli uzak siluet tepeleri
    addFarRidge(-48, -335, 250, 22, 11, 1.2);
    addFarRidge(-30, -405, 340, 36, 16, 2.7);
    addFarRidge(-48,  335, 250, 22, 11, 4.1);
    addFarRidge(-66,  405, 340, 36, 16, 5.5);

    const farHillMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        color: 0x7b92a6,
        roughness: 0.98,
        metalness: 0.0,
        fog: true
    }), {
        label: 'farHorizonHillsMat (Uzak Ufuk Tepeleri)',
        snowColor: 0xbcccd9, snowBlend: 0.65, snowRoughness: 0.98
    });
    const farHillsMesh = new THREE.Mesh(_mergeLocalGeos(farHillParts), farHillMat);
    farHillsMesh.name = 'Horizon_Distant_Hills';
    farHillsMesh.receiveShadow = false;
    farHillsMesh.castShadow = false;
    scene.add(farHillsMesh);

    // Vadi ufuk sis perdesi: nehrin uzak uclarini yumusakca gokyuzune eritir (1 DC)
    const mistCanvas = document.createElement('canvas');
    mistCanvas.width = 128; mistCanvas.height = 128;
    const mctx = mistCanvas.getContext('2d');
    const mg = mctx.createLinearGradient(0, 0, 0, 128);
    mg.addColorStop(0.0, 'rgba(205,218,230,0.0)');
    mg.addColorStop(0.45, 'rgba(205,218,230,0.34)');
    mg.addColorStop(0.78, 'rgba(205,218,230,0.52)');
    mg.addColorStop(1.0, 'rgba(205,218,230,0.0)');
    mctx.fillStyle = mg; mctx.fillRect(0, 0, 128, 128);
    const mistTex = new THREE.CanvasTexture(mistCanvas);
    mistTex.encoding = THREE.sRGBEncoding;

    const mistParts = [];
    [-255, 255].forEach(mz => {
        const g = new THREE.PlaneGeometry(135, 38);
        if (mz > 0) g.rotateY(Math.PI);
        g.translate(-48, 14, mz);
        mistParts.push(g);
    });
    const valleyMistMesh = new THREE.Mesh(_mergeLocalGeos(mistParts), new THREE.MeshBasicMaterial({
        map: mistTex, transparent: true, opacity: 0.72, depthWrite: false, fog: true, side: THREE.DoubleSide
    }));
    valleyMistMesh.name = 'Stream_Valley_Horizon_Mist';
    valleyMistMesh.renderOrder = 3;
    scene.add(valleyMistMesh);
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
    lampLightDefs.push({
        x: bx, y: canopyY - 1.1, z: bz - 2.0,
        color: 0xffe8b8, dayInt: 0.85, duskInt: 0.95, nightInt: 1.25,
        distance: 28, decay: 1.7
    });

    // Animated Fuel Station Attendant (Akaryakıt Görevlisi) with nozzle & flexible black hose!
    buildFuelAttendant(bx, bz);
}

function buildFuelAttendant(bx, bz) {
    const pumps = [
        { x: bx - 6.6, z: bz - 3.8 },
        { x: bx - 6.6, z: bz - 0.2 },
        { x: bx + 6.6, z: bz - 3.8 },
        { x: bx + 6.6, z: bz - 0.2 }
    ];
    const homePos = new THREE.Vector3(bx - 5.20, 0.26, bz - 0.2);
    const pumpAnchor = new THREE.Vector3(bx - 6.17, 1.62, bz - 0.2);
    const holsterPos = new THREE.Vector3(bx - 6.16, 1.24, bz - 0.2);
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

    // Pump holster brackets on both sides of all 4 real fuel pumps
    pumps.forEach(pm => {
        [-0.43, 0.43].forEach(sx => {
            const hMesh = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.12), metalMat);
            hMesh.position.set(pm.x + sx, 1.24, pm.z);
            scene.add(hMesh);
        });
    });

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
        seg.castShadow = false;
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
        activePumpAnchor: pumpAnchor.clone(),
        activeHolsterPos: holsterPos.clone(),
        pumps, stationX: bx, stationZ: bz, lockedPump: false,
        phase: 'idle', timer: 0, walkPhase: 0,
        targetPos: homePos.clone(), tankPos: holsterPos.clone()
    };
}

function buildSpeedBumps() {
    if (typeof SPEED_BUMPS === 'undefined' || !SPEED_BUMPS.length) return;
    // Build smooth raised-cosine speed bump geometry matching sampleSpeedBumpHeight 1:1
    const segsX = 12, segsZ = 14;
    const bGeo = new THREE.PlaneGeometry(11.0, 2.30, segsX, segsZ);
    bGeo.rotateX(-Math.PI / 2);
    const pos = bGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        const lx = Math.abs(pos.getX(i));
        const lz = Math.abs(pos.getZ(i));
        const edgeFade = lx > 4.95 ? Math.max(0, (5.5 - lx) / 0.55) : 1.0;
        const h = 0.135 * 0.5 * (1.0 + Math.cos(Math.PI * Math.min(1, lz / 1.15))) * edgeFade;
        pos.setY(i, h);
    }
    bGeo.computeVertexNormals();

    const bumpMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.hazard,
        roughness: 0.72,
        metalness: 0.08,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3
    }), {
        label: 'speedBumpMat (Kasisler → Kışta Hafif Karlı)',
        snowColor: 0xcbd7e4, snowBlend: 0.42, snowRoughness: 0.88
    });

    const bumpIM = new THREE.InstancedMesh(bGeo, bumpMat, SPEED_BUMPS.length);
    bumpIM.castShadow = true;
    bumpIM.receiveShadow = true;
    const d = new THREE.Object3D();
    SPEED_BUMPS.forEach((b, i) => {
        d.position.set(b.x, 0.038, b.z);
        d.rotation.set(0, b.axis === 'ew' ? Math.PI / 2 : 0, 0);
        d.scale.set(1, 1, 1);
        d.updateMatrix();
        bumpIM.setMatrixAt(i, d.matrix);
    });
    bumpIM.instanceMatrix.needsUpdate = true;
    scene.add(bumpIM);
}

function resetSnowBanks() {
    if (typeof SnowField !== 'undefined' && SnowField.ready) SnowField.reset();
}

function buildSnowWorld(roadCoords, blockCenters, shopSnowLips, extraRoofCaps) {
    snowWorldGroup = new THREE.Group();
    snowWorldGroup.name = 'Snow_World_Layer';
    snowWorldGroup.visible = false;

    // 1. Live 3D Deformable Snow Heightfield (replaces static road planes & puffy snow pillows!)
    if (typeof SnowField !== 'undefined' && typeof SnowField.init === 'function') {
        SnowField.init(roadCoords, blockCenters, snowWorldGroup);
    }

    // 2. Instanced Snow Caps over Building Roofs, Facility Roofs & Shopfront Sign Snow Lips (2 draw calls total!)
    const roofCapMat = new THREE.MeshStandardMaterial({
        map: Tex.snowParkGrass || null,
        bumpMap: Tex.snowBump || null,
        bumpScale: 0.22,
        roughnessMap: Tex.snowRough || null,
        color: 0xdce7f2,
        roughness: 1.0,
        envMapIntensity: 0.55
    });
    const dObj = new THREE.Object3D();
    const roofCaps = [
        { x: -24, y: 6.46, z:  70.0, w: 19.1, h: 0.18, d: 13.1 },
        { x: -24, y: 4.53, z:  83.5, w: 16.6, h: 0.16, d:  6.8 },
        { x:  24, y: 5.76, z: -70.0, w: 24.1, h: 0.18, d: 11.3 },
        { x:  24, y: 4.14, z: -59.0, w: 15.6, h: 0.16, d:  5.8 },
        { x: 122, y: 3.28, z: -88.5, w:  4.5, h: 0.16, d:  3.7 }
    ].concat(extraRoofCaps || []);                      // okul, polis merkezi, hastane (js/city-districts.js)
    blockCenters.forEach((bx, bi) => {
        blockCenters.forEach((bz, bj) => {
            if (bi < 2 || bj < 2) return;               // apartman yalniz guneydogudaki 4 blokta
            [
                { ox: -7.5, oz: -7.5, w: 12.15, d: 11.95, h: 11 + ((bi + bj) % 3) * 3.8 },
                { ox: 7.5, oz: -7.5, w: 11.95, d: 12.15, h: 14 + ((bi * 2 + bj) % 3) * 3.2 },
                { ox: -7.5, oz: 7.5, w: 11.95, d: 11.75, h: 9.5 + ((bi + bj * 2) % 3) * 3.4 },
                { ox: 7.5, oz: 7.5, w: 12.15, d: 11.95, h: 13 + ((bi + bj) % 2) * 4.5 }
            ].forEach(sp => {
                roofCaps.push({ x: bx + sp.ox, y: sp.h + 0.455, z: bz + sp.oz, w: sp.w, h: 0.25, d: sp.d });
            });
        });
    });
    const roofCapIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), roofCapMat, roofCaps.length);
    roofCapIM.receiveShadow = true;
    roofCaps.forEach((rc, i) => {
        dObj.position.set(rc.x, rc.y, rc.z);
        dObj.rotation.set(0, 0, 0);
        dObj.scale.set(rc.w, rc.h, rc.d);
        dObj.updateMatrix();
        roofCapIM.setMatrixAt(i, dObj.matrix);
    });
    roofCapIM.instanceMatrix.needsUpdate = true;
    snowWorldGroup.add(roofCapIM);

    if (Array.isArray(shopSnowLips) && shopSnowLips.length > 0) {
        const lipIM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.11, 1), roofCapMat, shopSnowLips.length);
        lipIM.castShadow = true; lipIM.receiveShadow = true;
        if (typeof detailShadowMeshes !== 'undefined') detailShadowMeshes.push(lipIM);
        shopSnowLips.forEach((sl, i) => {
            dObj.position.set(sl.x, sl.y, sl.z);
            dObj.rotation.set(0, 0, 0);
            dObj.scale.set(sl.w, 1, sl.d);
            dObj.updateMatrix();
            lipIM.setMatrixAt(i, dObj.matrix);
        });
        lipIM.instanceMatrix.needsUpdate = true;
        snowWorldGroup.add(lipIM);
    }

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

    // Crisp yellow/blue painted parking bay lines (rotated 180 deg: open side faces North z = -96!)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65, depthWrite: false });
    const bayGlow = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.14, depthWrite: false }));
    bayGlow.rotation.x = -Math.PI / 2;
    bayGlow.position.set(bx, 0.282, bz - 4.0);
    scene.add(bayGlow);

    [-10.5, -0.2, 10.5].forEach(ox => {
        const stripe = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 11.5), lineMat);
        stripe.rotation.x = -Math.PI / 2;
        stripe.position.set(bx + ox, 0.286, bz + 2.0);
        scene.add(stripe);
    });

    // Open blue steel municipal carport canopy spanning the parked trucks (south side: z = -70.0)!
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42, metalness: 0.35 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.65, roughness: 0.38 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });
    const shedRoof = new THREE.Mesh(new THREE.BoxGeometry(24, 0.55, 11.2), roofMat);
    shedRoof.position.set(bx, 5.4, bz + 2.0);
    shedRoof.castShadow = true; shedRoof.receiveShadow = true;
    scene.add(shedRoof);
    const shedTrim = new THREE.Mesh(new THREE.BoxGeometry(24.2, 0.20, 11.4), trimMat);
    shedTrim.position.set(bx, 5.15, bz + 2.0);
    scene.add(shedTrim);
    const dSignMat = new THREE.MeshStandardMaterial({ map: Tex.depotSign, emissive: 0x1e3a8a, emissiveMap: Tex.depotSign, emissiveIntensity: 0.40, roughness: 0.36 });
    const dSign = new THREE.Mesh(new THREE.BoxGeometry(12.5, 1.35, 0.18), dSignMat);
    dSign.position.set(bx, 6.25, bz - 3.6); dSign.rotation.y = Math.PI; scene.add(dSign);
    const dSignB = dSign.clone(); dSignB.position.set(bx, 6.25, bz + 7.6); dSignB.rotation.y = 0; scene.add(dSignB);

    [[-11.2, 7.0], [11.2, 7.0], [-11.2, -3.0], [11.2, -3.0]].forEach(([ox, oz]) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5.2, 0.45), postMat);
        p.position.set(bx + ox, 2.8, bz + oz); p.castShadow = true; scene.add(p);
        addAABBCollider(bx + ox, bz + oz, 0.65, 0.65, 5.2, false, true);
    });

    // Small municipal dispatch office at south edge (bz + 13.0, backs cleanly onto z = -48 rail side)
    const office = new THREE.Mesh(new THREE.BoxGeometry(15, 3.4, 5.2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.7 }));
    office.position.set(bx, 1.95, bz + 13.0); office.castShadow = true; scene.add(office);
    const oRoof = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.42, 5.8), roofMat);
    oRoof.position.set(bx, 3.85, bz + 13.0); scene.add(oRoof);
    addAABBCollider(bx, bz + 13.0, 15.4, 5.6, 4.0, true, true);

    // Subtle cool-white depot floodlight
    lampLightDefs.push({
        x: bx, y: 4.8, z: bz - 1.5,
        color: 0xd8ecff, dayInt: 0.75, duskInt: 0.90, nightInt: 1.20,
        distance: 28, decay: 1.7
    });
}

// Kantar govdesi: ust tabla, iki rampa ve yan pahlar; doku tepeden izdusum
function _buildWeighbridgeGeo() {
    const W = WEIGHBRIDGE, X = W.hw + W.ramp, Z = W.hd + W.side;
    const T = [[-W.hw, -W.hd], [W.hw, -W.hd], [W.hw, W.hd], [-W.hw, W.hd]], B = [[-X, -Z], [X, -Z], [X, Z], [-X, Z]];
    const pos = [], uv = [];
    const put = (p, y) => { pos.push(p[0], y, p[1]); uv.push(p[0] / (2 * X) + 0.5, 0.5 - p[1] / (2 * Z)); };
    const quad = (a, ya, b, yb, c, yc, d, yd) => { put(a, ya); put(c, yc); put(b, yb); put(a, ya); put(d, yd); put(c, yc); };
    quad(T[0], W.h, T[1], W.h, T[2], W.h, T[3], W.h);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(B[i], 0, B[j], 0, T[j], W.h, T[i], W.h); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
}
function _speckle(x, w, h, n, alpha) {
    for (let i = 0; i < n; i++) {
        x.fillStyle = Math.random() < 0.6 ? `rgba(20,18,14,${alpha})` : `rgba(255,250,240,${alpha * 0.8})`;
        const s = 1 + Math.random() * 3;
        x.fillRect(Math.random() * w, Math.random() * h, s, s);
    }
}
function _makeWeighbridgeTex() {
    const W = WEIGHBRIDGE, k = 66, w = Math.round(2 * (W.hw + W.ramp) * k), h = Math.round(2 * (W.hd + W.side) * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), r = W.ramp * k, s = W.side * k, tw = w - 2 * r, th = h - 2 * s;
    x.fillStyle = '#8d8a83'; x.fillRect(0, 0, w, h);                       // beton rampa
    x.strokeStyle = 'rgba(40,38,34,0.45)'; x.lineWidth = 3;
    for (let i = 1; i < 6; i++) [i * r / 6, w - i * r / 6].forEach(px => { x.beginPath(); x.moveTo(px, s); x.lineTo(px, h - s); x.stroke(); });
    x.fillStyle = '#5b636b'; x.fillRect(r, s, tw, th);                     // celik tabla
    x.fillStyle = 'rgba(255,255,255,0.10)';
    for (let py = s + 8, o = 0; py < h - s - 4; py += 12, o ^= 1) for (let px = r + 6 + o * 9; px < w - r - 8; px += 18) x.fillRect(px, py, 8, 3);
    x.strokeStyle = '#23282d'; x.lineWidth = 4;
    for (let i = 1; i < 4; i++) { x.beginPath(); x.moveTo(r + tw * i / 4, s); x.lineTo(r + tw * i / 4, h - s); x.stroke(); }
    x.beginPath(); x.moveTo(r, h / 2); x.lineTo(w - r, h / 2); x.stroke();
    x.strokeStyle = '#d9a514'; x.lineWidth = 12; x.strokeRect(r + 6, s + 6, tw - 12, th - 12);
    x.fillStyle = 'rgba(35,28,20,0.28)';                                   // lastik izleri
    x.fillRect(0, h / 2 - 1.12 * k, w, 0.42 * k); x.fillRect(0, h / 2 + 0.70 * k, w, 0.42 * k);
    _speckle(x, w, h, 2600, 0.14);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}
// Dokum alani boyasi (18 x 16 m): ince sari cerceve, tarali kenar ve kapidan gelene donuk yazi
function _makeDumpBayTex() {
    const k = 56, w = 18 * k, h = 16 * k, c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d'), m = 0.3 * k, b = 0.9 * k;
    x.fillStyle = 'rgba(214,164,32,0.10)'; x.fillRect(m, m, w - 2 * m, h - 2 * m);
    x.save();                                                              // tarali serit
    x.beginPath(); x.rect(m, m, w - 2 * m, h - 2 * m); x.rect(m + b, m + b, w - 2 * (m + b), h - 2 * (m + b)); x.clip('evenodd');
    x.strokeStyle = 'rgba(226,172,30,0.80)'; x.lineWidth = 0.28 * k;
    for (let i = -h; i < w; i += 0.8 * k) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); }
    x.restore();
    x.strokeStyle = 'rgba(232,178,32,0.95)'; x.lineWidth = 0.16 * k;
    x.strokeRect(m, m, w - 2 * m, h - 2 * m); x.strokeRect(m + b, m + b, w - 2 * (m + b), h - 2 * (m + b));
    x.translate(w / 2, h / 2); x.rotate(Math.PI / 2);
    x.fillStyle = 'rgba(236,184,40,0.85)'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = `bold ${1.7 * k}px Arial, sans-serif`; x.fillText('DÖKÜM ALANI', 0, 0, 12 * k);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'destination-out';                        // asinmis boya
    for (let i = 0; i < 5200; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.55})`; const s = 1 + Math.random() * 5; x.fillRect(Math.random() * w, Math.random() * h, s, s); }
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
    return t;
}

function buildLargeLandfill(fencePostPositions, bulbMat) {
    // 80m x 52m sculpted 3D rutted landfill pad: X = 112..192, Z = -108..-56 (Gate at z = -96!)
    const padGeo = new THREE.PlaneGeometry(80, 52, 48, 34);
    padGeo.rotateX(-Math.PI / 2);
    const pAttr = padGeo.attributes.position;
    for (let i = 0; i < pAttr.count; i++) {
        const wx = 152 + pAttr.getX(i);
        const wz = -82 + pAttr.getZ(i);
        pAttr.setY(i, typeof sampleTerrainRelief === 'function' ? sampleTerrainRelief(wx, wz, false) : 0);
    }
    padGeo.computeVertexNormals();
    const padMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.dirt, bumpMap: Tex.wasteBump, bumpScale: 0.14, roughness: 0.96
    }), {
        label: 'landfillPad (Döküm Sahası → Karlı Çamurlu)',
        snowMap: Tex.snowGround, snowBumpMap: Tex.snowBump, snowBumpScale: 0.34,
        snowRoughnessMap: Tex.snowRough, snowColor: 0xc8d4e0, snowBlend: 0.58, snowRoughness: 1.0,
        snowEnvMapIntensity: 0.55
    });
    const pad = new THREE.Mesh(padGeo, padMat);
    pad.position.set(152, 0.03, -82);
    pad.receiveShadow = true;
    scene.add(pad);

    const wallMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ color: 0x6b7278, roughness: 0.92 }), {
        label: 'landfillWallMat (Döküm Sahası Duvarları)', snowColor: 0xcbd7e4, snowBlend: 0.28, snowRoughness: 0.94
    });
    const wireMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.65, metalness: 0.5, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x2f353c, metalness: 0.65, roughness: 0.45 });

    const addWall = (cx, cz, w, d) => {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 2.4, d), wallMat);
        wall.position.set(cx, 1.2, cz); wall.castShadow = true; wall.receiveShadow = true; scene.add(wall);
        const wire = new THREE.Mesh(new THREE.BoxGeometry(w, 1.3, d > w ? d : 0.08), wireMat);
        wire.position.set(cx, 3.05, cz); scene.add(wire);
        addAABBCollider(cx, cz, w, d, 3.8, true, true);
    };
    addWall(152, -108, 80, 0.8);   // North
    addWall(152,  -56, 80, 0.8);   // South (leaves 2m clean buffer to z=-48 rail corridor)
    addWall(192,  -82, 0.8, 52);   // East
    addWall(112, -105.5, 0.8, 5.0);  // West North of gate (-108..-103)
    addWall(112,  -72.5, 0.8, 33.0); // West South of gate (-89..-56)

    for (let x = 112; x <= 192; x += 8) {
        fencePostPositions.push({ x, z: -108 }, { x, z: -56 });
    }
    for (let z = -108; z <= -56; z += 8) {
        fencePostPositions.push({ x: 192, z });
        if (Math.abs(z + 96) > 7.5) fencePostPositions.push({ x: 112, z });
    }

    // Overhead Gate Arch + Signs at X=112, Z=-96
    [-7.2, 7.2].forEach(dz => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.4, 1.1), wallMat);
        p.position.set(112, 3.2, -96 + dz); p.castShadow = true; scene.add(p);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.4, 15.6), steelMat);
    beam.position.set(112, 6.2, -96); scene.add(beam);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11.0, 2.8), new THREE.MeshBasicMaterial({ map: Tex.yardSign }));
    sign.rotation.y = -Math.PI / 2; sign.position.set(111.35, 6.2, -96); scene.add(sign);

    // Double Heavy Iron Swing Gates + Rising Barrier
    gateObj.leftPivot = new THREE.Group();
    gateObj.leftPivot.position.set(112, 0, -102.8);
    const gl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 6.8), steelMat);
    gl.position.set(0, 1.5, 3.4); gateObj.leftPivot.add(gl);
    scene.add(gateObj.leftPivot);

    gateObj.rightPivot = new THREE.Group();
    gateObj.rightPivot.position.set(112, 0, -89.2);
    const gr = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.0, 6.8), steelMat);
    gr.position.set(0, 1.5, -3.4); gateObj.rightPivot.add(gr);
    scene.add(gateObj.rightPivot);

    gateObj.barrierPivot = new THREE.Group();
    gateObj.barrierPivot.position.set(109.5, 1.1, -89.4);
    const barArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 12.4), new THREE.MeshStandardMaterial({ map: Tex.redWhiteStrip }));
    barArm.position.set(0, 0, -6.5);
    barArm.castShadow = true;
    gateObj.barrierPivot.add(barArm);
    scene.add(gateObj.barrierPivot);

    // Bariyerin yere basan parcalari: beton kaide, motor kutusu, sinyal diregi ve karsi taraftaki dayama diregi
    const barrierMat = registerSnowMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.25 }), {
        label: 'barrierMat (Kapı Bariyeri)', snowColor: 0xdce6f0, snowBlend: 0.12, snowRoughness: 0.8
    });
    const stdParts = [], swingParts = [];
    const barrierBox = (list, x, y, z, w, h, d, hex) => {
        const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); list.push({ geo: g, hex });
    };
    const CX = 109.98, CZ = -89.05;
    barrierBox(stdParts, CX, 0.10, CZ, 1.30, 0.32, 1.30, 0x8d8b84);       // beton kaide
    barrierBox(stdParts, CX, 0.79, CZ, 0.62, 1.10, 0.78, 0xd08a06);       // motor kutusu
    barrierBox(stdParts, CX, 1.37, CZ, 0.70, 0.07, 0.86, 0x23282d);       // kapak
    barrierBox(stdParts, CX - 0.32, 0.72, CZ + 0.02, 0.02, 0.66, 0.54, 0x9a6503); // servis kapagi
    barrierBox(stdParts, CX, 2.10, CZ + 0.24, 0.12, 1.50, 0.12, 0x3a4148);       // sinyal diregi
    barrierBox(stdParts, CX, 3.12, CZ + 0.24, 0.42, 0.72, 0.46, 0x14181c);       // sinyal kutusu
    barrierBox(stdParts, CX - 0.30, 3.40, CZ + 0.24, 0.26, 0.04, 0.44, 0x14181c); // siperlik
    barrierBox(stdParts, 109.5, 0.04, -101.75, 0.55, 0.20, 0.55, 0x8d8b84);       // dayama diregi
    barrierBox(stdParts, 109.5, 0.53, -101.75, 0.12, 0.88, 0.12, 0x3a4148);
    [-0.13, 0.13].forEach(dx => barrierBox(stdParts, 109.5 + dx, 1.06, -101.75, 0.05, 0.26, 0.12, 0x3a4148));
    barrierBox(stdParts, 109.5, 0.96, -101.75, 0.31, 0.05, 0.12, 0x3a4148);
    const barrierStand = new THREE.Mesh(_mergeColoredGeos(stdParts), barrierMat);
    barrierStand.castShadow = true; barrierStand.receiveShadow = true;
    scene.add(barrierStand);

    const hub = new THREE.CylinderGeometry(0.17, 0.17, 0.42, 14);         // mil + kolun baglandigi yuva + karsi agirlik
    hub.rotateZ(Math.PI / 2); hub.translate(0.06, 0, 0);
    swingParts.push({ geo: hub, hex: 0x23282d });
    barrierBox(swingParts, 0, 0, -0.18, 0.22, 0.26, 0.66, 0x23282d);
    barrierBox(swingParts, 0, 0, 0.42, 0.10, 0.14, 0.62, 0x23282d);
    barrierBox(swingParts, 0, 0, 0.62, 0.24, 0.36, 0.36, 0x9b1c1c);
    const barrierSwing = new THREE.Mesh(_mergeColoredGeos(swingParts), barrierMat);
    barrierSwing.castShadow = true;
    gateObj.barrierPivot.add(barrierSwing);
    addAABBCollider(CX, CZ, 0.95, 0.95, 1.4, false, true);

    gateObj.statusLightMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const sigLamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), gateObj.statusLightMat);
    sigLamp.position.set(CX - 0.21, 3.12, CZ + 0.24); scene.add(sigLamp);

    gateObj.collider = addAABBCollider(112, -96, 1.2, 13.6, 3.5, true, true);

    // Weighbridge Scale Platform & Security Booth
    const scale = new THREE.Mesh(_buildWeighbridgeGeo(), registerSnowMaterial(
        new THREE.MeshStandardMaterial({ map: _makeWeighbridgeTex(), roughness: 0.72, metalness: 0.15 }),
        { label: 'weighbridgeMat (Kantar)', snowColor: 0xdbe5ef, snowBlend: 0.45, snowRoughness: 0.9 }));
    scale.position.set(WEIGHBRIDGE.x, 0, WEIGHBRIDGE.z); scale.receiveShadow = true; scene.add(scale);

    const booth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 3.6), new THREE.MeshStandardMaterial({ color: 0xd9dce0, roughness: 0.78 }));
    booth.position.set(122, 1.6, -88.5); booth.castShadow = true; scene.add(booth);
    const boothGlass = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.1, 0.12), new THREE.MeshStandardMaterial({ color: 0x334155, emissive: 0xffd592, emissiveIntensity: 0.0, roughness: 0.2 }));
    boothGlass.position.set(122, 2.0, -90.32); scene.add(boothGlass);
    nightWindowMats.push(boothGlass.material);
    addAABBCollider(122, -88.5, 4.6, 3.8, 3.2, true, true);

    // Yellow Dump Bay Pad at X=148, Z=-82
    const bayTex = _makeDumpBayTex();
    const bayPad = new THREE.Mesh(new THREE.PlaneGeometry(18, 16), new THREE.MeshStandardMaterial({
        map: bayTex, emissive: 0xffffff, emissiveMap: bayTex, emissiveIntensity: 0.10, roughness: 0.92, transparent: true,
        depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    }));
    bayPad.receiveShadow = true;
    bayPad.rotation.x = -Math.PI / 2; bayPad.position.set(DUMP_BAY_CENTER.x, 0.045, DUMP_BAY_CENTER.z); scene.add(bayPad);

    // Multi-faceted Rugged Garbage Mounds
    const moundMat = registerSnowMaterial(new THREE.MeshStandardMaterial({
        map: Tex.wasteMound, bumpMap: Tex.wasteBump, bumpScale: 0.18, roughness: 0.98
    }), {
        label: 'landfillMoundMat (Döküm Tepeleri → Karlı)',
        snowMap: Tex.snowMountain, snowBumpMap: Tex.wasteBump, snowBumpScale: 0.26,
        snowColor: 0xdce6f0, snowBlend: 0.62, snowRoughness: 0.96, snowEnvMapIntensity: 0.50
    });
    const moundGeo = new THREE.ConeGeometry(12.2, 6.2, 14, 3);
    const posAttr = moundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        if (py > -2.5) {
            posAttr.setX(i, posAttr.getX(i) + (Math.random() - 0.5) * 1.5);
            posAttr.setZ(i, posAttr.getZ(i) + (Math.random() - 0.5) * 1.5);
        }
    }
    moundGeo.computeVertexNormals();
    landfillMoundMesh = new THREE.Mesh(moundGeo, moundMat);
    landfillMoundMesh.position.set(DUMP_MOUND_CENTER.x, 2.8, DUMP_MOUND_CENTER.z);
    landfillMoundMesh.castShadow = true; landfillMoundMesh.receiveShadow = true;
    scene.add(landfillMoundMesh);

    const m2 = new THREE.Mesh(new THREE.ConeGeometry(7.8, 4.2, 12), moundMat);
    m2.position.set(177, 1.9, -98); scene.add(m2);
    const m3 = new THREE.Mesh(new THREE.ConeGeometry(8.0, 4.4, 12), moundMat);
    m3.position.set(177, 2.0, -66); scene.add(m3);
    addCircleCollider(DUMP_MOUND_CENTER.x, DUMP_MOUND_CENTER.z, 10.4, 6, false, true);
    addCircleCollider(177, -98, 6.8, 4.2, false, true);
    addCircleCollider(177, -66, 7.0, 4.4, false, true);

    // Parked Tracked Bulldozer inside Landfill
    const doz = new THREE.Group();
    doz.position.set(154, 0, -64);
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
    addAABBCollider(154, -64, 4.2, 4.8, 3.2, false, true);

    // Tall Floodlight Towers
    [[118, -104], [186, -104], [186, -60], [136, -60]].forEach(([fx, fz]) => {
        const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 11.5, 8), steelMat);
        tower.position.set(fx, 5.75, fz); scene.add(tower);
        const head = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.75, 0.65), bulbMat);
        head.position.set(fx, 11.5, fz); scene.add(head);
        lampLightDefs.push({
            x: fx, y: 11.0, z: fz,
            color: 0xfff0d1, dayInt: 0, duskInt: 0.95, nightInt: 2.2,
            distance: 48, decay: 1.5
        });
    });
}

function _mergeLocalGeos(geos) {
    let totalVerts = 0, totalIdx = 0;
    for (let i = 0; i < geos.length; i++) {
        const g = geos[i];
        totalVerts += g.attributes.position.count;
        totalIdx += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(totalVerts * 3);
    const norm = new Float32Array(totalVerts * 3);
    const uv = new Float32Array(totalVerts * 2);
    const idx = new Uint32Array(totalIdx);
    let vOff = 0, iOff = 0;
    for (let i = 0; i < geos.length; i++) {
        const g = geos[i];
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vOff * 3);
        norm.set(g.attributes.normal.array, vOff * 3);
        if (g.attributes.uv) uv.set(g.attributes.uv.array, vOff * 2);
        if (g.index) {
            const ia = g.index.array;
            for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
            iOff += ia.length;
        } else {
            for (let k = 0; k < vc; k++) idx[iOff + k] = vOff + k;
            iOff += vc;
        }
        vOff += vc;
        g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
}

function _mergeColoredGeos(parts) {
    let totalV = 0, totalI = 0;
    for (let i = 0; i < parts.length; i++) {
        const g = parts[i].geo;
        totalV += g.attributes.position.count;
        totalI += g.index ? g.index.count : g.attributes.position.count;
    }
    const pos = new Float32Array(totalV * 3);
    const norm = new Float32Array(totalV * 3);
    const col = new Float32Array(totalV * 3);
    const idx = new Uint32Array(totalI);
    const tc = new THREE.Color();
    let vOff = 0, iOff = 0;
    for (let i = 0; i < parts.length; i++) {
        const g = parts[i].geo;
        tc.setHex(parts[i].hex);
        const vc = g.attributes.position.count;
        pos.set(g.attributes.position.array, vOff * 3);
        norm.set(g.attributes.normal.array, vOff * 3);
        for (let v = 0; v < vc; v++) {
            const ci = (vOff + v) * 3;
            col[ci] = tc.r; col[ci + 1] = tc.g; col[ci + 2] = tc.b;
        }
        if (g.index) {
            const ia = g.index.array;
            for (let k = 0; k < ia.length; k++) idx[iOff + k] = ia[k] + vOff;
            iOff += ia.length;
        } else {
            for (let k = 0; k < vc; k++) idx[iOff + k] = vOff + k;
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

// Konteynerin on yuzundeki etiket: dokunun sol ceyregi duz beyaz (boya rengi kose renginden gelir), sag dort ucte uc etiket
function _makeBinLabelTex() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, 512, 256);
    x.fillStyle = '#0b3f94'; x.fillRect(136, 8, 368, 78);
    x.lineWidth = 6; x.strokeStyle = '#0b3f94'; x.strokeRect(136, 8, 368, 240);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = '#ffffff'; x.font = 'bold 54px Arial, sans-serif'; x.fillText('BELEDİYE', 320, 50);
    x.fillStyle = '#0b3f94'; x.font = 'bold 34px Arial, sans-serif';
    x.fillText('EVSEL ATIK', 320, 116);
    x.font = 'bold 22px Arial, sans-serif'; x.fillText('Çöpünüzü poşetle atınız', 320, 156);
    for (let i = 0; i < 10; i++) {                       // reflektor serit
        x.fillStyle = i % 2 ? '#f4f4f4' : '#d01f2a';
        x.beginPath();
        x.moveTo(142 + i * 36, 242); x.lineTo(178 + i * 36, 242); x.lineTo(196 + i * 36, 184); x.lineTo(160 + i * 36, 184);
        x.closePath(); x.save(); x.clip(); x.fillRect(139, 184, 362, 58); x.restore();
    }
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;                                      // GLB'nin UV duzeni
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
}

// Mavi 770 L konteyner (assets/container/trash_container.glb, blender/build_trash_container.py).
// Yuklenince her konteynerin basit yedek parcalarinin yerini alir; mentese, tasan cop ve teker dugumleri ayni kalir.
function loadBinModel(loader) {
    loader.load('assets/container/trash_container.glb?m=1', gltf => {   // model degisince artir (tarayici onbellegi)
        const part = n => gltf.scene.getObjectByName(n);
        const body = part('Bin_Body'), lid = part('Bin_Lid'), trash = part('Bin_Trash'), wheel = part('Bin_Wheel');
        const seen = new Set();
        [body, lid, trash, wheel].forEach(p => p.traverse(o => {
            if (!o.isMesh) return;
            o.castShadow = p === body || p === lid;
            o.receiveShadow = true;
            const m = o.material;
            if (seen.has(m)) return;
            seen.add(m);
            if (m.name.indexOf('Plastic') >= 0) { m.map = _makeBinLabelTex(); m.envMapIntensity = 0.8; }
            if (m.name.indexOf('Steel') >= 0) m.envMapIntensity = 1.3;
            attachWinterWeatheringShader(m, { tag: 'bin', splashMaxY: 0.55, splashStrength: 0.5, snowTopStrength: 0.95 });
        }));
        lid.position.set(0, 0, 0);
        bins.forEach(b => {
            b.group.children.filter(o => o.isMesh && o !== b.marker).forEach(o => b.group.remove(o));
            b.lidPivot.clear();
            b.trashGroup.clear();
            b.group.add(body.clone());
            b.lidPivot.add(lid.clone());
            b.trashGroup.add(trash.clone());
            b.casterWheels = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => {
                const w = wheel.clone();
                w.position.set(sx * 0.47, 0.105, sz * 0.30);
                b.group.add(w);
                return w;
            });
        });
    }, undefined, () => {});                              // yuklenemezse yedek konteynerler kalir
}

function buildFullDumpsters() {
    const spots = [
        { x: 7.4, z: 18, rotY: Math.PI / 2 },
        { x: -7.4, z: -22, rotY: -Math.PI / 2 },
        { x: 40.6, z: -18, rotY: -Math.PI / 2 },
        { x: 55.4, z: 22, rotY: Math.PI / 2 },
        { x: -88.6, z: -22, rotY: Math.PI / 2 },
        { x: -24, z: 7.4, rotY: 0 },
        { x: 18, z: -7.4, rotY: 0 },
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

    const binMergedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.48, metalness: 0.34 });
    const lidMergedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.58, metalness: 0.22 });
    const trashMergedMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.68 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.85, roughness: 0.28 });
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.88 });
    const markerMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.86 });

    // Instanced curb slots & ground contact shadows (30 -> 2 draw calls)
    const slotGeo = new THREE.PlaneGeometry(2.1, 1.9);
    slotGeo.rotateX(-Math.PI / 2);
    const slotIM = new THREE.InstancedMesh(slotGeo, new THREE.MeshBasicMaterial({ map: Tex.binZone, transparent: true }), spots.length);

    const binShadowGeo = new THREE.PlaneGeometry(1.9, 1.55);
    binShadowGeo.rotateX(-Math.PI / 2);
    const binShadowIM = new THREE.InstancedMesh(binShadowGeo, new THREE.MeshBasicMaterial({
        map: Tex.contactShadow, transparent: true, opacity: 0.85, depthWrite: false
    }), spots.length);
    binShadowIM.position.y = 0.26;
    binShadowIM.renderOrder = 6;

    const sDummy = new THREE.Object3D();
    spots.forEach((sp, i) => {
        sDummy.position.set(sp.x, 0.255, sp.z);
        sDummy.rotation.set(0, 0, 0);
        sDummy.scale.set(1, 1, 1);
        sDummy.updateMatrix();
        slotIM.setMatrixAt(i, sDummy.matrix);

        sDummy.position.set(sp.x, 0, sp.z);
        sDummy.rotation.set(0, sp.rotY, 0);
        sDummy.updateMatrix();
        binShadowIM.setMatrixAt(i, sDummy.matrix);
    });
    slotIM.instanceMatrix.needsUpdate = true;
    binShadowIM.instanceMatrix.needsUpdate = true;
    scene.add(slotIM, binShadowIM);
    snowContactLiftRefs.push({ obj: binShadowIM, dryY: 0.26, snowY: 0.342 });

    // 1. Merged vertex-colored body + inner cavity + ribs + reflective strips (4 -> 1 mesh per bin!)
    const bodyParts = [];
    const bMain = new THREE.BoxGeometry(1.24, 0.86, 0.94); bMain.translate(0, 0.64, 0);
    bodyParts.push({ geo: bMain, hex: 0x2270ce });
    const bInner = new THREE.BoxGeometry(1.14, 0.14, 0.84); bInner.translate(0, 1.04, 0);
    bodyParts.push({ geo: bInner, hex: 0x1b2026 });
    [0.42, 0.68, 0.94].forEach(ry => {
        const g = new THREE.BoxGeometry(1.28, 0.045, 0.98); g.translate(0, ry, 0);
        bodyParts.push({ geo: g, hex: 0x195aae });
    });
    const topRimG = new THREE.BoxGeometry(1.34, 0.07, 1.04); topRimG.translate(0, 1.07, 0);
    bodyParts.push({ geo: topRimG, hex: 0x195aae });
    [-0.645, 0.645].forEach(rx => {
        const g = new THREE.BoxGeometry(0.02, 0.10, 0.18); g.translate(rx, 0.72, 0.34);
        bodyParts.push({ geo: g, hex: 0xfbbf24 });
    });
    [-0.48, 0.48].forEach(sx => {
        const g = new THREE.BoxGeometry(0.16, 0.10, 0.02); g.translate(sx, 0.72, 0.495);
        bodyParts.push({ geo: g, hex: 0xfbbf24 });
    });
    const binBodyMergedGeo = _mergeColoredGeos(bodyParts);

    // 2. Shared galvanized steel pins, grab bar & caster forks (1 mesh per bin)
    const steelParts = [];
    [-0.66, 0.66].forEach(tx => {
        const g = new THREE.CylinderGeometry(0.036, 0.036, 0.14, 10);
        g.rotateZ(Math.PI / 2); g.translate(tx, 0.84, 0);
        steelParts.push(g);
    });
    const hG = new THREE.CylinderGeometry(0.022, 0.022, 1.18, 8);
    hG.rotateZ(Math.PI / 2); hG.translate(0, 0.92, 0.56);
    steelParts.push(hG);
    [-0.56, 0.56].forEach(hx => {
        const g = new THREE.BoxGeometry(0.04, 0.04, 0.12); g.translate(hx, 0.92, 0.50);
        steelParts.push(g);
    });
    const wheelCoords = [[-0.48, -0.36], [0.48, -0.36], [-0.48, 0.36], [0.48, 0.36]];
    wheelCoords.forEach(([wx, wz]) => {
        const fk = new THREE.BoxGeometry(0.11, 0.15, 0.09); fk.translate(wx, 0.18, wz);
        steelParts.push(fk);
        const hb = new THREE.CylinderGeometry(0.04, 0.04, 0.074, 8);
        hb.rotateZ(Math.PI / 2); hb.translate(wx, 0.105, wz);
        steelParts.push(hb);
    });
    const steelGeo = _mergeLocalGeos(steelParts);

    // 3. Merged hinged lid (base + dome + 3 ribs + steel handle = 1 mesh per bin!)
    const lidParts = [];
    const lidB = new THREE.BoxGeometry(1.32, 0.06, 1.02); lidB.translate(0, 0.03, 0.47);
    lidParts.push({ geo: lidB, hex: 0x195aae });
    const lidD = new THREE.BoxGeometry(1.24, 0.11, 0.86); lidD.translate(0, 0.095, 0.47);
    lidParts.push({ geo: lidD, hex: 0x2270ce });
    [-0.36, 0, 0.36].forEach(rx => {
        const g = new THREE.BoxGeometry(0.06, 0.13, 0.88); g.translate(rx, 0.10, 0.47);
        lidParts.push({ geo: g, hex: 0x2270ce });
    });
    const lidH = new THREE.CylinderGeometry(0.018, 0.018, 0.38, 8);
    lidH.rotateZ(Math.PI / 2); lidH.translate(0, 0.07, 0.99);
    lidParts.push({ geo: lidH, hex: 0x9aa3ad });
    const lidMergedGeo = _mergeColoredGeos(lidParts);

    // 4. Merged overflowing trash (2 bags + tilted cardboard box = 1 mesh per bin!)
    const bag1G = new THREE.DodecahedronGeometry(0.24, 1); bag1G.translate(-0.28, 1.11, 0.08);
    const bag2G = new THREE.DodecahedronGeometry(0.22, 1); bag2G.translate(0.24, 1.09, -0.04);
    const boxG = new THREE.BoxGeometry(0.32, 0.22, 0.26);
    boxG.rotateX(0.25); boxG.rotateY(0.4); boxG.rotateZ(0.18); boxG.translate(0.0, 1.15, 0.14);
    const trashMergedGeo = _mergeColoredGeos([
        { geo: bag1G, hex: 0x111827 },
        { geo: bag2G, hex: 0x1d4ed8 },
        { geo: boxG,  hex: 0xa17c52 }
    ]);

    const casterGeo = new THREE.CylinderGeometry(0.105, 0.105, 0.068, 10); casterGeo.rotateZ(Math.PI / 2);
    const markerGeo = new THREE.ConeGeometry(0.38, 0.72, 6); markerGeo.rotateX(Math.PI);

    spots.forEach((sp, idx) => {
        const binGroup = new THREE.Group();
        binGroup.position.set(sp.x, 0.24, sp.z);
        binGroup.rotation.y = sp.rotY;

        const body = new THREE.Mesh(binBodyMergedGeo, binMergedMat);
        body.castShadow = true; body.receiveShadow = true;
        binGroup.add(body);
        binGroup.add(new THREE.Mesh(steelGeo, steelMat));

        const lidPivot = new THREE.Group();
        lidPivot.position.set(0, 1.11, -0.47);
        const lidMain = new THREE.Mesh(lidMergedGeo, lidMergedMat);
        lidMain.castShadow = true;
        lidPivot.add(lidMain);
        lidPivot.rotation.x = -0.34;
        binGroup.add(lidPivot);

        const trashGroup = new THREE.Group();
        trashGroup.add(new THREE.Mesh(trashMergedGeo, trashMergedMat));
        binGroup.add(trashGroup);

        const casterWheels = [];
        wheelCoords.forEach(([wx, wz]) => {
            const cw = new THREE.Mesh(casterGeo, wheelMat);
            cw.position.set(wx, 0.105, wz);
            binGroup.add(cw);
            casterWheels.push(cw);
        });

        const marker = new THREE.Mesh(markerGeo, markerMat);
        marker.position.y = 2.5;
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

const _nearestLampIdx = [-1, -1, -1];
const _nearestLampD2 = [Infinity, Infinity, Infinity];
function updateNearestLampLights() {
    if (!lampLightPool.length || !lampLightDefs.length || typeof vehicle === 'undefined') return;
    const tod = (typeof state !== 'undefined' && state.timeOfDay) ? state.timeOfDay : 0;
    const vx = vehicle.pos.x, vz = vehicle.pos.z;
    _nearestLampIdx[0] = -1; _nearestLampIdx[1] = -1; _nearestLampIdx[2] = -1;
    _nearestLampD2[0] = Infinity; _nearestLampD2[1] = Infinity; _nearestLampD2[2] = Infinity;

    for (let i = 0; i < lampLightDefs.length; i++) {
        const def = lampLightDefs[i];
        const inten = tod === 2 ? def.nightInt : (tod === 1 ? def.duskInt : def.dayInt);
        if (inten <= 0.01) continue;
        const dx = def.x - vx, dz = def.z - vz;
        const d2 = dx * dx + dz * dz;
        if (d2 > 5625) continue; // 75m culling
        if (d2 < _nearestLampD2[0]) {
            _nearestLampD2[2] = _nearestLampD2[1]; _nearestLampIdx[2] = _nearestLampIdx[1];
            _nearestLampD2[1] = _nearestLampD2[0]; _nearestLampIdx[1] = _nearestLampIdx[0];
            _nearestLampD2[0] = d2; _nearestLampIdx[0] = i;
        } else if (d2 < _nearestLampD2[1]) {
            _nearestLampD2[2] = _nearestLampD2[1]; _nearestLampIdx[2] = _nearestLampIdx[1];
            _nearestLampD2[1] = d2; _nearestLampIdx[1] = i;
        } else if (d2 < _nearestLampD2[2]) {
            _nearestLampD2[2] = d2; _nearestLampIdx[2] = i;
        }
    }

    for (let k = 0; k < lampLightPool.length; k++) {
        const pl = lampLightPool[k];
        const idx = _nearestLampIdx[k];
        if (idx === -1) {
            pl.intensity = 0;
        } else {
            const def = lampLightDefs[idx];
            pl.position.set(def.x, def.y, def.z);
            pl.color.setHex(def.color);
            pl.distance = def.distance;
            pl.decay = def.decay;
            pl.intensity = tod === 2 ? def.nightInt : (tod === 1 ? def.duskInt : def.dayInt);
        }
    }
}
