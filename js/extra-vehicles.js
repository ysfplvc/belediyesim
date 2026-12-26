/**
 * ============================================================
 * 6D. FAZ 4: 3 YENİ BELEDİYE ARACI & OYNANIŞ DÖNGÜLERİ
 *     1) Belediye Otobüsü ('bus')      -> 7 Durak, kapı + yolcu binişi
 *     2) Asfalt Bakım ('asphalt')      -> 5 Çukur, duba + sıcak asfalt yama
 *     3) Sepetli Aydınlatma ('bucket') -> 5 Arızalı Sokak Lambası + hidrolik sepet
 * ============================================================
 */
let busWorldRoot = null, busWorldSusp = null;
let asphaltWorldRoot = null, asphaltWorldSusp = null;
let bucketWorldRoot = null, bucketWorldSusp = null;

const blenderBus = {
    loaded: true, glbLoaded: false, bodyGroup: null, wheelsGroup: null,
    steerPivotFL: null, steerPivotFR: null, rollingWheels: [], wheelNodes: [],
    kinematics: null, beaconMats: [], doorLeaves: [], doorAmt: 0
};
const blenderAsphalt = {
    loaded: true, glbLoaded: false, bodyGroup: null, wheelsGroup: null,
    steerPivotFL: null, steerPivotFR: null, rollingWheels: [], wheelNodes: [],
    kinematics: null, beaconMats: []
};
const blenderBucket = {
    loaded: true, glbLoaded: false, bodyGroup: null, wheelsGroup: null,
    steerPivotFL: null, steerPivotFR: null, rollingWheels: [], wheelNodes: [],
    kinematics: null, beaconMats: [], turret: null, boom1: null, boomExt: null, boom2: null, basket: null,
    cylBarrel: null, cylRod: null, feet: null
};

const ExtraVehicles = (function () {
    const potholes = [];
    const faultyLamps = [];
    const coneMeshes = [];
    let potholeGroup = null;
    let faultMarkerGroup = null;
    let busStopMarker = null;
    let activeJob = null; // { kind: 'bus'|'asphalt'|'bucket', target, t, phase }

    // --- Ortak Yardımcı: Prosedürel Yedek Tekerlek & Gövde Kurucu ---
    function _makeFallbackWheels(frontZ, rearZ, trackX, radius) {
        const wGrp = new THREE.Group();
        const tireMat = attachWinterWeatheringShader(
            new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.86, metalness: 0.04 }),
            { isTire: true, tireAxleY: true, splashMaxY: 0.95, splashStrength: 0.78, snowTopStrength: 0.14, tag: 'ext_tire' }
        );
        const rimMat = attachWinterWeatheringShader(
            new THREE.MeshStandardMaterial({ color: 0xa2abb5, roughness: 0.34, metalness: 0.80 }),
            { isRim: true, tireAxleY: true, splashStrength: 0.70, tag: 'ext_rim' }
        );
        const mkW = (isDual) => {
            const g = new THREE.Group();
            const offs = isDual ? [-0.16, 0.16] : [0];
            offs.forEach(ox => {
                const t = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.28, 18), tireMat);
                t.rotation.z = Math.PI / 2; t.position.x = ox; t.castShadow = true; g.add(t);
                const r = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.56, radius * 0.56, 0.30, 14), rimMat);
                r.rotation.z = Math.PI / 2; r.position.x = ox; g.add(r);
            });
            g.userData.rollSign = 1;
            g.userData.radius = radius;
            return g;
        };
        const spFL = new THREE.Group(); spFL.name = 'SteerPivot_FL'; spFL.position.set( trackX, radius, frontZ);
        const wFL = mkW(false); wFL.name = 'Wheel_FL'; spFL.add(wFL);
        const spFR = new THREE.Group(); spFR.name = 'SteerPivot_FR'; spFR.position.set(-trackX, radius, frontZ);
        const wFR = mkW(false); wFR.name = 'Wheel_FR'; spFR.add(wFR);
        const wRL = mkW(true);  wRL.name = 'Wheel_RL'; wRL.position.set( trackX - 0.06, radius, rearZ);
        const wRR = mkW(true);  wRR.name = 'Wheel_RR'; wRR.position.set(-trackX + 0.06, radius, rearZ);
        [spFL, spFR, wRL, wRR].forEach(n => { n.userData.baseY = n.position.y; wGrp.add(n); });
        return {
            wheelsGrp: wGrp, spFL, spFR,
            rollingWheels: [wFL, wFR, wRL, wRR],
            wheelNodes: [spFL, spFR, wRL, wRR],
            kinematics: {
                frontZ, rearZ, wheelbase: frontZ - rearZ,
                frontTrack: trackX * 2, rearTrack: (trackX - 0.06) * 2,
                offsets: [[trackX, frontZ], [-trackX, frontZ], [trackX - 0.06, rearZ], [-trackX + 0.06, rearZ]],
                wheelRadii: [radius, radius, radius, radius]
            }
        };
    }

    function _makePaintMat(hex, vehKey) {
        return attachWinterWeatheringShader(new THREE.MeshStandardMaterial({
            color: hex, roughness: 0.44, metalness: 0.14, envMapIntensity: 1.15
        }), { vehicleKey: vehKey, splashMaxY: 1.55, splashStrength: 0.90, snowTopStrength: 0.85, tag: 'ext_' + vehKey });
    }

    function _makeLedSignTex(line1, line2, bg, fg) {
        const c = document.createElement('canvas'); c.width = 512; c.height = 128;
        const x = c.getContext('2d');
        x.fillStyle = bg; x.fillRect(0, 0, 512, 128);
        x.fillStyle = fg; x.font = 'bold 44px ui-monospace, monospace';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText(line1, 256, 46, 480);
        x.font = 'bold 28px sans-serif';
        x.fillText(line2, 256, 94, 480);
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
        return t;
    }

    // Dort kapi kanadi: 1'ler on pervazdan, 2'ler arka pervazdan menteseli; ikisi de iceri dogru katlanir
    function _findDoorLeaves(root) {
        return ['F1', 'F2', 'M1', 'M2'].map(n => ({ node: root.getObjectByName('Bus_Door_' + n), dir: n[1] === '1' ? -1 : 1 })).filter(l => l.node);
    }

    function _bindBucketNodes(root) {
        const n = s => root.getObjectByName('Bucket_' + s) || null;
        Object.assign(blenderBucket, {
            turret: n('Turret'), boom1: n('Boom1'), boomExt: n('Boom1_Ext'), boom2: n('Boom2'), basket: n('Basket'),
            cylBarrel: n('Cyl'), cylRod: n('Rod'), feet: n('Feet')
        });
        _attachTechnician();
    }

    // --- 1. BELEDİYE OTOBÜSÜ (Prosedürel Yedek + GLB Yükleyici) ---
    function _buildFallbackBus() {
        const body = new THREE.Group(); body.name = 'Fallback_Bus_Body';
        const cab = new THREE.Group(); cab.name = 'Cab_Body'; body.add(cab);
        const blueMat = _makePaintMat(0x1d4ed8, 'bus');
        const whiteMat = _makePaintMat(0xf1f5f9, 'bus');
        const darkMat = _makePaintMat(0x1f2937, 'bus');
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.45 });
        const amberMat = new THREE.MeshStandardMaterial({ color: 0xff8f00, emissive: 0xff8f00, emissiveIntensity: 1.2, roughness: 0.25 });

        // Alt & ust otobus govdesi (9.2m uzun, 2.48m genis, 3.1m yuksek)
        const lower = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.15, 9.2), blueMat);
        lower.position.set(0, 1.02, 0.0); lower.castShadow = true; lower.receiveShadow = true; cab.add(lower);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.49, 0.22, 9.22), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }));
        stripe.position.set(0, 1.56, 0.0); cab.add(stripe);
        const upper = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.36, 9.1), whiteMat);
        upper.position.set(0, 2.94, 0.0); upper.castShadow = true; cab.add(upper);
        const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.28, 3.6), whiteMat);
        acUnit.position.set(0, 3.24, -0.4); cab.add(acUnit);
        // Panoramik on ve yan camlar
        const ws = new THREE.Mesh(new THREE.BoxGeometry(2.36, 1.28, 0.08), glassMat);
        ws.position.set(0, 2.22, 4.58); cab.add(ws);
        [-1.23, 1.23].forEach(sx => {
            const sw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.16, 8.6), glassMat);
            sw.position.set(sx, 2.24, -0.05); cab.add(sw);
        });
        // On dijital hat tabelasi
        const ledTex = _makeLedSignTex('HAT 01 • RİNG', 'BELEDİYE HALK OTOBÜSÜ', '#09111a', '#fbbf24');
        const ledMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.34), new THREE.MeshBasicMaterial({ map: ledTex }));
        ledMesh.position.set(0, 2.94, 4.59); cab.add(ledMesh);
        // Hareketli sag yolcu kapilari (-X kaldirim tarafi)
        const doorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.3 });
        [['F1', 3.88, 0.53, -1], ['F2', 2.82, 0.53, 1], ['M1', 0.78, 0.63, -1], ['M2', -0.48, 0.63, 1]].forEach(([n, z, w, s]) => {
            const g = new THREE.BoxGeometry(0.08, 2.08, w - 0.01); g.translate(0, 1.52, s * w / 2);
            const leaf = new THREE.Mesh(g, doorMat);
            leaf.name = 'Bus_Door_' + n; leaf.position.set(-1.24, 0, z); body.add(leaf);
        });
        // Tamponlar & tepe ikaz
        [4.62, -4.62].forEach(bz => {
            const bm = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.36, 0.18), darkMat);
            bm.position.set(0, 0.56, bz); body.add(bm);
        });
        const beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.14, 10), amberMat);
        beacon.position.set(0, 3.18, 3.8); body.add(beacon);

        blenderBus.bodyGroup = body;
        blenderBus.doorLeaves = _findDoorLeaves(body);
        blenderBus.beaconMats = [amberMat];

        const w = _makeFallbackWheels(2.65, -2.15, 1.06, 0.50);
        blenderBus.wheelsGroup = w.wheelsGrp;
        blenderBus.steerPivotFL = w.spFL; blenderBus.steerPivotFR = w.spFR;
        blenderBus.rollingWheels = w.rollingWheels; blenderBus.wheelNodes = w.wheelNodes;
        blenderBus.kinematics = w.kinematics;

        busWorldRoot = new THREE.Group(); busWorldRoot.name = 'Bus_World_Root';
        busWorldSusp = new THREE.Group(); busWorldSusp.name = 'Bus_World_Susp';
        busWorldRoot.add(busWorldSusp);
        busWorldSusp.add(body);
        busWorldRoot.add(w.wheelsGrp);
        busWorldRoot.visible = false;
        addFuelFillers('bus', body);
        if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('bus', body);
        blenderHazardState.busMeshes = _attachHazardBlinkers(body, 'bus').meshes;
        scene.add(busWorldRoot);
    }

    // --- 2. ASFALT BAKIM KAMYONETİ (Prosedürel Yedek + GLB Yükleyici) ---
    function _buildFallbackAsphalt() {
        const body = new THREE.Group(); body.name = 'Fallback_Asphalt_Body';
        const cab = new THREE.Group(); cab.name = 'Cab_Body'; body.add(cab);
        const ylwMat = _makePaintMat(0xeab308, 'asphalt');
        const darkMat = _makePaintMat(0x1f242b, 'asphalt');
        const steelMat = _makePaintMat(0x64748b, 'asphalt');
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.1, transparent: true, opacity: 0.45 });
        const amberMat = new THREE.MeshStandardMaterial({ color: 0xff8f00, emissive: 0xff8f00, emissiveIntensity: 1.4, roughness: 0.22 });

        // Sari belediye bakim kabini + acik kasa + sicak asfalt kazani + kompaktör + dubalar
        const cabBox = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.02, 2.05), ylwMat);
        cabBox.position.set(0, 1.92, 2.52); cabBox.castShadow = true; cab.add(cabBox);
        const ws = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.88, 0.08), glassMat);
        ws.position.set(0, 2.34, 3.56); cab.add(ws);
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.42, 4.15), darkMat);
        bed.position.set(0, 1.18, -0.78); bed.castShadow = true; body.add(bed);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 2.15, 16), steelMat);
        tank.rotation.x = Math.PI / 2; tank.position.set(0, 1.98, -0.25); tank.castShadow = true; body.add(tank);
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.95, 8), darkMat);
        chimney.position.set(0.45, 2.85, 0.35); body.add(chimney);
        const compactor = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.56, 0.85), ylwMat);
        compactor.position.set(-0.52, 1.66, -2.05); body.add(compactor);
        // Kasa ustunde yedek turuncu dubalar
        const coneM = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
        [0.45, 0.72].forEach(cx => {
            const cn = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.52, 10), coneM);
            cn.position.set(cx, 1.64, -2.15); body.add(cn);
        });
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.24), amberMat);
        beacon.position.set(0, 3.02, 2.85); body.add(beacon);

        blenderAsphalt.bodyGroup = body;
        blenderAsphalt.beaconMats = [amberMat];

        const w = _makeFallbackWheels(2.35, -1.35, 1.02, 0.48);
        blenderAsphalt.wheelsGroup = w.wheelsGrp;
        blenderAsphalt.steerPivotFL = w.spFL; blenderAsphalt.steerPivotFR = w.spFR;
        blenderAsphalt.rollingWheels = w.rollingWheels; blenderAsphalt.wheelNodes = w.wheelNodes;
        blenderAsphalt.kinematics = w.kinematics;

        asphaltWorldRoot = new THREE.Group(); asphaltWorldRoot.name = 'Asphalt_World_Root';
        asphaltWorldSusp = new THREE.Group(); asphaltWorldSusp.name = 'Asphalt_World_Susp';
        asphaltWorldRoot.add(asphaltWorldSusp);
        asphaltWorldSusp.add(body);
        asphaltWorldRoot.add(w.wheelsGrp);
        asphaltWorldRoot.visible = false;
        addFuelFillers('asphalt', body);
        if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('asphalt', body);
        blenderHazardState.asphaltMeshes = _attachHazardBlinkers(body, 'asphalt').meshes;
        scene.add(asphaltWorldRoot);
    }

    // --- 3. SEPETLİ AYDINLATMA / ELEKTRİK BAKIM ARACI (Prosedürel Yedek + GLB Yükleyici) ---
    function _buildFallbackBucket() {
        const body = new THREE.Group(); body.name = 'Fallback_Bucket_Body';
        const cab = new THREE.Group(); cab.name = 'Cab_Body'; body.add(cab);
        const whtMat = _makePaintMat(0xeef2f6, 'bucket');
        const orgMat = _makePaintMat(0xf97316, 'bucket');
        const darkMat = _makePaintMat(0x1f2937, 'bucket');
        const glassMat = new THREE.MeshStandardMaterial({ color: 0x101820, roughness: 0.1, transparent: true, opacity: 0.45 });
        const amberMat = new THREE.MeshStandardMaterial({ color: 0xff8f00, emissive: 0xff8f00, emissiveIntensity: 1.4, roughness: 0.22 });

        const cabBox = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.02, 2.05), whtMat);
        cabBox.position.set(0, 1.92, 2.52); cabBox.castShadow = true; cab.add(cabBox);
        const ws = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.88, 0.08), glassMat);
        ws.position.set(0, 2.34, 3.56); cab.add(ws);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(2.32, 0.56, 4.10), whtMat);
        deck.position.set(0, 1.24, -0.78); deck.castShadow = true; body.add(deck);

        // Hareketli kule > ana bom > teleskop > ust bom > sepet: GLB ile ayni mafsal yerleri (bkz. BOOM)
        const joint = (name, parent, x, y, z) => { const g = new THREE.Group(); g.name = 'Bucket_' + name; g.position.set(x, y, z); parent.add(g); return g; };
        const part = (parent, w, h, d, x, y, z, mat) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); };
        const turret = joint('Turret', body, 0, BOOM.y0, BOOM.z0);
        part(turret, 0.80, 0.90, 0.60, -0.05, 0.45, 0.10, darkMat);
        const boom1 = joint('Boom1', turret, BOOM.x1, BOOM.y1, -BOOM.r1);
        part(boom1, 0.24, 0.30, 2.9, 0, 0, -1.45, orgMat);
        const ext = joint('Boom1_Ext', boom1, 0, 0, 0);
        part(ext, 0.18, 0.22, 2.4, 0, 0, -2.05, darkMat);
        const boom2 = joint('Boom2', ext, -BOOM.x1, 0, -BOOM.L1);
        part(boom2, 0.16, 0.20, BOOM.L2, 0, 0, BOOM.L2 / 2, whtMat);
        const basket = joint('Basket', boom2, 0.12, 0, BOOM.L2);
        part(basket, 0.90, 0.06, 0.80, 0.49, -BOOM.drop, 0, whtMat);
        [[0.90, 0.03, 0, 0.40], [0.90, 0.03, 0, -0.40], [0.03, 0.80, 0.45, 0], [0.03, 0.80, -0.45, 0]].forEach(([w, d, x, z]) =>
            part(basket, w, 0.70, d, 0.49 + x, -BOOM.drop + 0.35, z, orgMat));

        const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.24), amberMat);
        beacon.position.set(0, 3.02, 2.85); body.add(beacon);

        blenderBucket.bodyGroup = body;
        _bindBucketNodes(body);
        blenderBucket.beaconMats = [amberMat];

        const w = _makeFallbackWheels(2.35, -1.35, 1.02, 0.48);
        blenderBucket.wheelsGroup = w.wheelsGrp;
        blenderBucket.steerPivotFL = w.spFL; blenderBucket.steerPivotFR = w.spFR;
        blenderBucket.rollingWheels = w.rollingWheels; blenderBucket.wheelNodes = w.wheelNodes;
        blenderBucket.kinematics = w.kinematics;

        bucketWorldRoot = new THREE.Group(); bucketWorldRoot.name = 'Bucket_World_Root';
        bucketWorldSusp = new THREE.Group(); bucketWorldSusp.name = 'Bucket_World_Susp';
        bucketWorldRoot.add(bucketWorldSusp);
        bucketWorldSusp.add(body);
        bucketWorldRoot.add(w.wheelsGrp);
        bucketWorldRoot.visible = false;
        addFuelFillers('bucket', body);
        if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges('bucket', body);
        blenderHazardState.bucketMeshes = _attachHazardBlinkers(body, 'bucket').meshes;
        scene.add(bucketWorldRoot);
    }

    // Opsiyonel GLB yukseltmesi (Blender scriptleri calistirilinca otomatik devreye girer)
    function _tryLoadGLB(loader, key, url, store, rootObj, suspObj, rootName) {
        if (!loader) return;
        loader.load(url, gltf => {
            const root = gltf.scene;
            _prepGLBMeshes(root);
            _applyTruckWeathering(root, key);
            _setupCabGlass(root);
            _bindExteriorCab(store, root);
            const model = root.getObjectByName(rootName) || root;

            const bodyGrp = new THREE.Group(); bodyGrp.name = 'GLB_' + key + '_Body';
            const wheelsGrp = new THREE.Group(); wheelsGrp.name = 'GLB_' + key + '_Wheels';
            const spFL = model.getObjectByName('SteerPivot_FL');
            const spFR = model.getObjectByName('SteerPivot_FR');
            const wFL = model.getObjectByName('Wheel_FL');
            const wFR = model.getObjectByName('Wheel_FR');
            const wRL = model.getObjectByName('Wheel_RL');
            const wRR = model.getObjectByName('Wheel_RR');
            if (spFL) _reparentKeepLocal(spFL, wheelsGrp);
            if (spFR) _reparentKeepLocal(spFR, wheelsGrp);
            if (wRL) _reparentKeepLocal(wRL, wheelsGrp);
            if (wRR) _reparentKeepLocal(wRR, wheelsGrp);
            bodyGrp.add(model);
            if (typeof _buildExteriorWindowWeather === 'function') _buildExteriorWindowWeather(store, model);

            // Eski yedek meshleri kaldir
            if (store.bodyGroup && store.bodyGroup.parent) store.bodyGroup.parent.remove(store.bodyGroup);
            if (store.wheelsGroup && store.wheelsGroup.parent) store.wheelsGroup.parent.remove(store.wheelsGroup);

            const ws = [wFL, wFR, wRL, wRR].filter(Boolean);
            ws.forEach(w => { w.userData.rollSign = 1; });
            const wNodes = [spFL, spFR, wRL, wRR];
            wNodes.forEach(n => { if (n) n.userData.baseY = n.position.y; });

            store.bodyGroup = bodyGrp;
            store.wheelsGroup = wheelsGrp;
            store.steerPivotFL = spFL; store.steerPivotFR = spFR;
            store.rollingWheels = ws; store.wheelNodes = wNodes;
            store.kinematics = _measureVehicleKinematics(wheelsGrp, spFL, spFR, wFL, wFR, wRL, wRR);
            store.beaconMats = _collectMatByName(bodyGrp, 'Mat_Amber_Beacon');
            store.glbLoaded = true;

            if (key === 'bus') {
                store.doorLeaves = _findDoorLeaves(model);
            } else if (key === 'bucket') {
                _bindBucketNodes(model);
            }

            addFuelFillers(key, bodyGrp);
            if (typeof CityExtras !== 'undefined') CityExtras.attachVehicleBadges(key, bodyGrp);
            blenderHazardState[key + 'Meshes'] = _attachHazardBlinkers(bodyGrp, key).meshes;
            suspObj.add(bodyGrp);
            rootObj.add(wheelsGrp);
            if (typeof applyActiveVehicleVisuals === 'function') applyActiveVehicleVisuals();
            console.log(`Blender GLB yüklendi: ${url}`);
        }, undefined, () => { /* GLB yoksa prosedurel yedek sorunsuz calisir */ });
    }

    // --- 4. Dünya Görev Nesneleri: 5 Asfalt Çukuru + 5 Arızalı Sokak Lambası + Otobüs Durak İşaretçisi ---
    function _makePotholeTex(patched) {
        const c = document.createElement('canvas'); c.width = 128; c.height = 128;
        const x = c.getContext('2d');
        x.clearRect(0, 0, 128, 128);
        if (patched) {
            x.fillStyle = '#252b33';
            x.beginPath(); x.ellipse(64, 64, 54, 42, 0.18, 0, Math.PI * 2); x.fill();
            x.strokeStyle = 'rgba(15,20,26,0.75)'; x.lineWidth = 4; x.stroke();
        } else {
            // Catlakli koyu asfalt cukuru
            x.fillStyle = '#333a44';
            x.beginPath(); x.ellipse(64, 64, 54, 42, 0.18, 0, Math.PI * 2); x.fill();
            x.fillStyle = '#14171c';
            x.beginPath(); x.ellipse(64, 64, 38, 28, 0.18, 0, Math.PI * 2); x.fill();
            x.strokeStyle = '#0b0e12'; x.lineWidth = 3;
            for (let i = 0; i < 6; i++) {
                const a = i * 1.05;
                x.beginPath(); x.moveTo(64 + Math.cos(a) * 28, 64 + Math.sin(a) * 20);
                x.lineTo(64 + Math.cos(a) * 58, 64 + Math.sin(a) * 46); x.stroke();
            }
        }
        const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
        return t;
    }

    function _buildWorldJobs() {
        // A) 5 Asfalt cukuru (ana caddelerde)
        const holeTex = _makePotholeTex(false);
        const patchTex = _makePotholeTex(true);
        const holeCoords = [
            [  3.0, -18.0], [ 45.0,  22.0], [-24.0,   3.0],
            [ 72.0,  45.0], [-93.0, -24.0]
        ];
        potholeGroup = new THREE.Group(); potholeGroup.name = 'City_Potholes';
        const pGeo = new THREE.PlaneGeometry(2.2, 1.7); pGeo.rotateX(-Math.PI / 2);
        holeCoords.forEach(([px, pz], idx) => {
            const mat = new THREE.MeshBasicMaterial({ map: holeTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
            const mesh = new THREE.Mesh(pGeo, mat);
            mesh.position.set(px, 0.062, pz);
            mesh.renderOrder = 5;
            potholeGroup.add(mesh);
            potholes.push({ id: idx, pos: new THREE.Vector3(px, 0.06, pz), mesh, mat, holeTex, patchTex, patched: false });
        });
        scene.add(potholeGroup);

        // 4 adet gecici guvenlik dubasi (yama aninda cukurun etrafina dizilir)
        const cMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.42 });
        const cGeo = new THREE.ConeGeometry(0.18, 0.56, 10); cGeo.translate(0, 0.28, 0);
        for (let i = 0; i < 4; i++) {
            const cm = new THREE.Mesh(cGeo, cMat);
            cm.visible = false; cm.castShadow = true;
            scene.add(cm);
            coneMeshes.push(cm);
        }

        // B) 5 Arizali Sokak Lambasi (mevcut sokak lambalarindan secilir)
        faultMarkerGroup = new THREE.Group(); faultMarkerGroup.name = 'Faulty_Lamp_Markers';
        const srcLamps = (typeof window._cityLampCoords !== 'undefined' && window._cityLampCoords.length >= 5)
            ? window._cityLampCoords
            : [{ x: -7.8, z: -7.8, rotY: 0 }, { x: 40.2, z: -7.8, rotY: 0 }, { x: 8.2, z: 40.2, rotY: Math.PI }, { x: 56.2, z: 40.2, rotY: Math.PI }, { x: -88.2, z: 8.2, rotY: 0 }];
        const step = Math.max(1, Math.floor(srcLamps.length / 5));
        const glowGeo = new THREE.SphereGeometry(0.28, 10, 8);
        for (let i = 0; i < 5; i++) {
            const lp = srcLamps[(i * step) % srcLamps.length];
            const dir = lp.rotY === 0 ? 1 : -1;
            const lx = lp.x + dir * 1.12, lz = lp.z;
            const mat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
            const orb = new THREE.Mesh(glowGeo, mat);
            orb.position.set(lx, 6.55, lz);
            faultMarkerGroup.add(orb);
            faultyLamps.push({ id: i, pos: new THREE.Vector3(lx, 0, lz), pole: new THREE.Vector3(lp.x, 0, lp.z), orb, mat, fixed: false });
        }
        scene.add(faultMarkerGroup);

        // C) Aktif otobus duragi zemini halka isaretcisi
        const ringGeo = new THREE.RingGeometry(1.6, 2.05, 24); ringGeo.rotateX(-Math.PI / 2);
        busStopMarker = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false }));
        busStopMarker.position.y = 0.08;
        busStopMarker.visible = false;
        scene.add(busStopMarker);
    }

    function init(loader) {
        const hasBus = VEHICLE_KEYS.includes('bus');              // listede yoksa otobus hic kurulmaz ve indirilmez
        if (hasBus) _buildFallbackBus();
        _buildFallbackAsphalt();
        _buildFallbackBucket();
        _buildWorldJobs();
        if (hasBus) _tryLoadGLB(loader, 'bus', 'assets/bus/city_bus.glb?m=4', blenderBus, busWorldRoot, busWorldSusp, 'Bus_Root');
        _tryLoadGLB(loader, 'asphalt', 'assets/asphalt/asphalt_truck.glb?m=4', blenderAsphalt, asphaltWorldRoot, asphaltWorldSusp, 'Asphalt_Root');
        _tryLoadGLB(loader, 'bucket', 'assets/bucket/bucket_truck.glb?m=5', blenderBucket, bucketWorldRoot, bucketWorldSusp, 'Bucket_Root');
    }

    function getTargetBusStop() {
        if (typeof CityExtras === 'undefined' || !CityExtras.BUS_STOPS.length) return null;
        return CityExtras.BUS_STOPS[(state.busNextStop || 0) % CityExtras.BUS_STOPS.length];
    }

    function getNearestPothole(maxDist = Infinity) {
        if (state.weather === 2) return null;
        let best = null, bd = maxDist;
        for (let i = 0; i < potholes.length; i++) {
            const p = potholes[i];
            if (p.patched) continue;
            const d = vehicle.pos.distanceTo(p.pos);
            if (d < bd) { bd = d; best = p; }
        }
        return best;
    }

    function getNearestFaultyLamp(maxDist = Infinity) {
        let best = null, bd = maxDist;
        for (let i = 0; i < faultyLamps.length; i++) {
            const l = faultyLamps[i];
            if (l.fixed) continue;
            const d = Math.hypot(vehicle.pos.x - l.pos.x, vehicle.pos.z - l.pos.z);
            if (d < bd) { bd = d; best = l; }
        }
        return best;
    }

    // --- 5. Sepetli platform: mafsal cozumu, yol planlama, sepetteki teknisyen ---
    // Olculer blender/build_bucket_truck.py ile ayni (metre). "r" kulenin baktigi yonde yatay uzaklik, "x" bunun saginda kalan yanal kayma.
    // Durus q = { yaw: kule donusu, t1: ana bom acisi, b: ust bomun yatayla acisi (katliyken PI), e: teleskop uzamasi }
    const BOOM = Object.freeze({
        y0: 1.10, z0: 0.10,                          // kule ekseni (arac ekseninde)
        x1: -0.30, y1: 0.95, r1: -0.25,              // ana bom mafsali (kuleye gore)
        L1: 3.25, L2: 2.20, extMax: 1.40,            // bom boylari, teleskop payi
        bx: 0.61, drop: 0.83, hx: 0.45, hz: 0.40,    // sepet merkezi, pim altindaki taban, yari olculer
        cylA: [0.05, 0.40], cylB: [1.00, 0.79],      // silindirin kule ve bom uclari [r, y]
        floorY: 5.00                                 // calisirken sepet tabaninin yerden yuksekligi
    });
    const STOW = Object.freeze({ yaw: 0, t1: 0, b: Math.PI, e: 0 });
    const boomPose = { yaw: 0, t1: 0, b: Math.PI, e: 0, feet: 0 };
    const _ease = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
    const _mix = (a, b, u) => a + (b - a) * u;

    function _applyBoomPose() {
        const s = blenderBucket, q = boomPose;
        if (!s.turret) return;
        const t2 = q.b - Math.PI - q.t1;
        s.turret.rotation.y = q.yaw;
        s.boom1.rotation.x = q.t1;
        s.boomExt.position.z = -q.e;
        s.boom2.rotation.x = t2;
        s.basket.rotation.x = -(q.t1 + t2);          // sepet her durusta yere paralel
        if (s.feet) s.feet.position.y = -0.375 * q.feet;
        if (s.cylBarrel && s.cylRod) {               // silindirin iki yarisi birbirine bakar
            const [ar, ay] = BOOM.cylA, br = BOOM.cylB[0] - BOOM.r1, by = BOOM.cylB[1] - BOOM.y1, c = Math.cos(q.t1), n = Math.sin(q.t1);
            const turn = Math.atan2(BOOM.y1 + br * n + by * c - ay, BOOM.r1 + br * c - by * n - ar) - Math.atan2(BOOM.cylB[1] - ay, BOOM.cylB[0] - ar);
            s.cylBarrel.rotation.x = turn;
            s.cylRod.rotation.x = turn - q.t1;
        }
    }

    // Durustan dirsek ve sepet pimi konumu (kule ekseninde r, y)
    function _boomPoints(q) {
        const L = BOOM.L1 + q.e;
        const er = BOOM.r1 + L * Math.cos(q.t1), ey = BOOM.y0 + BOOM.y1 + L * Math.sin(q.t1);
        return { er, ey, pr: er + BOOM.L2 * Math.cos(q.b), py: ey + BOOM.L2 * Math.sin(q.b) };
    }

    // Sepet merkezi (cx, cz) ve taban yuksekligi icin mafsal acilari; ulasilamiyorsa null
    function _solveBoom(cx, cz, floorY, e) {
        const dx = cx, dz = cz - BOOM.z0, d2 = dx * dx + dz * dz - BOOM.bx * BOOM.bx;
        if (d2 <= 0) return null;
        const r = Math.sqrt(d2), X = r - BOOM.r1, Y = floorY + BOOM.drop - BOOM.y0 - BOOM.y1, L = BOOM.L1 + e, D = Math.hypot(X, Y);
        if (D >= L + BOOM.L2 - 0.02 || D <= L - BOOM.L2 + 0.02) return null;
        const t1 = Math.atan2(Y, X) - Math.acos((L * L + D * D - BOOM.L2 * BOOM.L2) / (2 * L * D));
        const b = Math.atan2(Y - L * Math.sin(t1), X - L * Math.cos(t1));
        if (t1 < 0.10 || t1 > 1.33 || b < -0.35) return null;
        return { yaw: Math.atan2(-dx, -dz) + Math.atan2(BOOM.bx, r), t1, b, e };
    }

    // Bu durusta kol, sepet ya da teknisyen bir seye degiyor mu? env: arac eksenindeki direk, lamba ve yuksek engeller
    function _boomBlocked(q, env) {
        const p = _boomPoints(q), sn = Math.sin(q.yaw), cs = Math.cos(q.yaw), floor = p.py - BOOM.drop;
        const toR = (x, z) => -(x * sn + (z - BOOM.z0) * cs), toX = (x, z) => x * cs - (z - BOOM.z0) * sn;    // arac ekseni -> kule ekseni
        const box = (x, r, hx, r0, r1) => Math.hypot(Math.max(0, Math.abs(x) - hx), Math.max(0, r0 - r, r - r1));
        const near = (x, r) => Math.min(                                                                       // noktanin kola/sepete yatay uzakligi
            box(x - BOOM.x1, r, 0.14, BOOM.r1 - 0.2, p.er + 0.15), box(x, r, 0.10, Math.min(p.pr, p.er), Math.max(p.pr, p.er) + 0.15),
            box(x - BOOM.bx, r, BOOM.hx, p.pr - BOOM.hz, p.pr + BOOM.hz));
        if (near(toX(env.pole.x, env.pole.z), toR(env.pole.x, env.pole.z)) < 0.23) return true;   // direk yaricapi 0.12 + pay
        for (let i = 0; i <= 6; i++) {                                                                         // lamba kolu ve basligi
            const u = i / 6 * 1.28, x = env.pole.x + (env.lamp.x - env.pole.x) * u, z = env.pole.z + (env.lamp.z - env.pole.z) * u;
            const lx = toX(x, z), lr = toR(x, z);
            if (Math.hypot(lx - BOOM.bx, lr - p.pr) < 0.42 && floor + 1.85 > env.armY && floor < env.armY + 0.3) return true;
            if (floor + 1.12 > env.armY && floor < env.armY + 0.3 && box(lx - BOOM.bx, lr, BOOM.hx, p.pr - BOOM.hz, p.pr + BOOM.hz) < 0.15) return true;
            if (p.ey + 0.2 > env.armY && Math.hypot(lx, lr - p.er) < 0.45) return true;
        }
        for (const o of env.solids) {
            if (o.top > floor - 0.1 && near(toX(o.x, o.z), toR(o.x, o.z)) < o.r) return true;
        }
        if (p.pr - BOOM.hz < 0.38 && p.pr + BOOM.hz > -0.62 && floor < 2.90) return true;                       // operator kabini
        // Sofor kabini (z > 1.35, |x| < 1.25, ust 3.15): sepet koseleri ve bomlarin alt yuzu
        const overCab = (x, r) => { const wx = x * cs - r * sn, wz = BOOM.z0 - x * sn - r * cs; return wz > 1.30 && wz < 3.9 && Math.abs(wx) < 1.30; };
        for (const x of [-BOOM.hx, 0, BOOM.hx]) for (const r of [-BOOM.hz, 0, BOOM.hz]) if (floor < 3.30 && overCab(BOOM.bx + x, p.pr + r)) return true;
        for (let u = 0; u <= 1; u += 0.1) {
            if (_mix(BOOM.y0 + BOOM.y1, p.ey, u) < 3.40 && overCab(BOOM.x1, _mix(BOOM.r1, p.er, u))) return true;
            if (_mix(p.ey, p.py, u) < 3.35 && overCab(0, _mix(p.er, p.pr, u))) return true;
        }
        return false;
    }

    function _pathPose(plan, stage, u, out) {
        const { mid, goal } = plan;
        if (stage === 0) {                            // ust bom once acilir ki sepet operator kabinine surtmesin
            out.yaw = 0; out.e = 0; out.t1 = _mix(0, mid.t1, _ease(u)); out.b = _mix(Math.PI, mid.b, _ease(u * 1.35));
        } else if (stage === 1) {
            out.yaw = _mix(0, goal.yaw, _ease(u)); out.e = 0; out.t1 = mid.t1; out.b = mid.b;
        } else {
            out.yaw = goal.yaw; out.t1 = _mix(mid.t1, goal.t1, _ease(u)); out.b = _mix(mid.b, goal.b, _ease(u)); out.e = _mix(0, goal.e, _ease(u * 1.25 - 0.25));
        }
        return out;
    }

    // Aracin durdugu yerden lambaya engelsiz bir hareket arar: { goal, mid, dur } ya da null (biraz yanasmasi gerekir)
    const _bpM = new THREE.Matrix4(), _bpV = new THREE.Vector3(), _bpQ = {};
    function _planBoom(lamp) {
        const root = blenderBucket.turret && blenderBucket.turret.parent;
        if (!root) return null;
        root.updateWorldMatrix(true, false);
        _bpM.copy(root.matrixWorld).invert();
        const loc = (x, y, z) => { _bpV.set(x, y, z).applyMatrix4(_bpM); return { x: _bpV.x, y: _bpV.y, z: _bpV.z }; };
        const L = loc(lamp.pos.x, 6.53, lamp.pos.z), env = { lamp: L, pole: loc(lamp.pole.x, 0, lamp.pole.z), armY: L.y, solids: [] };
        if (Math.hypot(L.x, L.z) > 8) return null;
        const floorY = L.y - 6.53 + BOOM.floorY;
        for (const c of worldColliders) {
            if (c.h < 3.5 || c.kind === 'lamp' || !c.active) continue;
            const qx = c.type === 'circle' ? c.cx : Math.max(c.cx - c.hx, Math.min(c.cx + c.hx, lamp.pos.x));
            const qz = c.type === 'circle' ? c.cz : Math.max(c.cz - c.hz, Math.min(c.cz + c.hz, lamp.pos.z));
            if (Math.hypot(qx - lamp.pos.x, qz - lamp.pos.z) > 7) continue;
            const o = loc(qx, c.h, qz);
            env.solids.push({ x: o.x, z: o.z, top: o.y + (c.kind === 'tree' ? 2 : 0), r: c.type === 'circle' ? c.r + (c.kind === 'tree' ? 1.2 : 0.3) : 0.35 });
        }
        const goals = [];
        for (const d of [0.62, 0.70, 0.80, 0.90]) for (let a = 0; a < 36; a++) {
            const cx = L.x + Math.cos(a * Math.PI / 18) * d, cz = L.z + Math.sin(a * Math.PI / 18) * d;
            for (let e = 0; e <= BOOM.extMax + 1e-6; e += 0.2) {
                const g = _solveBoom(cx, cz, floorY, e);
                if (!g || _boomBlocked(g, env)) continue;
                while (g.yaw > Math.PI) g.yaw -= 2 * Math.PI;
                while (g.yaw < -Math.PI) g.yaw += 2 * Math.PI;
                g.cost = Math.abs(g.t1 - 0.95) + Math.max(0, 0.5 - g.b) + e * 0.25 + Math.abs(g.yaw) * 0.10 + Math.abs(d - 0.70) * 2;
                // teknisyen lambayi onune alsin: lamba sepetin dis tarafinda kalmali
                const rel = Math.atan2(-(L.x - cx), -(L.z - cz)) - g.yaw;
                g.face = Math.atan2(Math.sin(rel), Math.cos(rel));
                g.cost += Math.abs(g.face) * 0.35;
                goals.push(g);
            }
        }
        goals.sort((a, b) => a.cost - b.cost);
        for (const goal of goals.slice(0, 40)) {
            for (const [t1, b] of [[0.90, 2.20], [1.10, 2.25], [0.70, 2.10], [1.25, 1.95]]) {
                for (const yaw of [goal.yaw, goal.yaw - Math.sign(goal.yaw) * 2 * Math.PI]) {
                    const plan = { goal: Object.assign({}, goal, { yaw }), mid: { t1, b } };
                    let ok = true;
                    for (let s = 0; s < 3 && ok; s++) for (let i = 1; i <= 24 && ok; i++) ok = !_boomBlocked(_pathPose(plan, s, i / 24, _bpQ), env);
                    if (!ok) continue;
                    plan.dur = [3.0, 0.6 + Math.abs(yaw) / 1.0, 2.2];
                    return plan;
                }
            }
        }
        return null;
    }

    // Aracin durdugu yerden yetisilen arizali lamba. near: yakinda lamba var ama kol yetismiyor.
    const reach = { x: NaN, z: NaN, h: NaN, n: -1, lamp: null, plan: null, near: false };
    function getReachableLamp() {
        const p = vehicle.pos;
        if (Math.abs(p.x - reach.x) + Math.abs(p.z - reach.z) < 0.03 && Math.abs(vehicle.heading - reach.h) < 0.005 && reach.n === (state.lampsFixed || 0)) return reach;
        const lamp = getNearestFaultyLamp(11.0);
        Object.assign(reach, { x: p.x, z: p.z, h: vehicle.heading, n: state.lampsFixed || 0, lamp, near: !!lamp, plan: lamp ? _planBoom(lamp) : null });
        return reach;
    }

    // Sepetteki teknisyen: temizlik gorevlisi modelinin kopyasi, yalnizca calisma sirasinda gorunur
    let techSource = null, tech = null;
    function setTechnicianModel(src) { techSource = src; _attachTechnician(); }
    function _attachTechnician() {
        if (!techSource || !blenderBucket.basket) return;
        if (!tech) {
            const root = techSource.clone(true), n = s => root.getObjectByName(s);
            root.traverse(o => {
                if (!o.isSkinnedMesh) return;
                o.bind(new THREE.Skeleton(o.skeleton.bones.map(b => n(b.name)), o.skeleton.boneInverses), o.bindMatrix);
                o.frustumCulled = false;
            });
            tech = {
                id: 2, root, pelvis: n('Pelvis'), torsoGroup: n('Torso'), headGroup: n('Head'),
                leftArm: { shoulder: n('Shoulder_R'), elbow: n('Elbow_R') }, rightArm: { shoulder: n('Shoulder_L'), elbow: n('Elbow_L') },
                leftLeg: { hip: n('Hip_R'), knee: n('Knee_R') }, rightLeg: { hip: n('Hip_L'), knee: n('Knee_L') }
            };
            tech.pelvisBaseY = tech.pelvis.position.y;
            root.visible = false;
        }
        tech.root.position.set(0.49, -BOOM.drop, 0);
        blenderBucket.basket.add(tech.root);
    }
    function _poseTechnician(elapsed, working, face) {
        if (!tech) return;
        tech.root.visible = true;
        tech.root.rotation.y = _lerpVal(tech.root.rotation.y, Math.PI + face, 0.10);
        if (!working) { setWorkerOperateControlPose(tech, elapsed); return; }
        const k = 0.14, tw = Math.sin(elapsed * 9) * 0.10;
        tech.pelvis.position.y = _lerpVal(tech.pelvis.position.y, tech.pelvisBaseY, k);
        _lerpRot(tech.pelvis, 0, 0, 0, k);
        _lerpRot(tech.torsoGroup, 0.06, 0, 0, k);
        _lerpRot(tech.headGroup, -0.24, 0, 0, k);
        [[tech.leftLeg, -0.05], [tech.rightLeg, 0.05]].forEach(([l, z]) => { _lerpRot(l.hip, 0, 0, z, k); _lerpRot(l.knee, 0.04, 0, 0, k); });
        _lerpRot(tech.leftArm.shoulder, -1.72, 0, 0.16, k);
        _lerpRot(tech.leftArm.elbow, -0.34, 0, 0, k);
        _lerpRot(tech.rightArm.shoulder, -1.80 + tw, 0, -0.14 + tw, k);
        _lerpRot(tech.rightArm.elbow, -0.46 - tw, 0, 0, k);
    }

    const FEET_T = 0.9, FIX_T = 2.4, DOWN = 1.3;      // ayak inisi, tamir suresi, inis hiz carpani
    function _updateBucketJob(job, elapsed) {
        const [d0, d1, d2] = job.plan.dur, up = d0 + d1 + d2;
        const back = job.t > FEET_T + up + FIX_T;
        // Ortak yol degiskeni: 0 = park, up = lambada; inis ayni yolun tersidir
        const s = back ? up - (job.t - FEET_T - up - FIX_T) * DOWN : Math.min(up, job.t - FEET_T);
        if (s <= 0) Object.assign(boomPose, STOW);
        else if (s < d0) _pathPose(job.plan, 0, s / d0, boomPose);
        else if (s < d0 + d1) _pathPose(job.plan, 1, (s - d0) / d1, boomPose);
        else _pathPose(job.plan, 2, (s - d0 - d1) / d2, boomPose);
        boomPose.feet = back ? 1 - _ease(-s / DOWN / FEET_T) : _ease(job.t / FEET_T);
        const working = !back && s >= up - 0.3;
        _poseTechnician(elapsed, working, s > d0 + d1 ? job.plan.goal.face : 0);

        const step = back ? 4 : s < 0 ? 0 : s < d0 ? 1 : s < d0 + d1 ? 2 : s < up ? 3 : 3.5;
        if (step !== job.step) {
            job.step = step;
            if (step !== 3.5) audio.playHydraulic(1.6, step === 4 ? 150 : 110, step === 4 ? 100 : 175);
        }
        if (!job.repaired && job.t >= FEET_T + up + FIX_T - 0.6) {
            job.repaired = true;
            job.target.fixed = true;
            if (typeof audio.playElectricFix === 'function') audio.playElectricFix();
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '✨ Sokak lambası onarıldı! Sepet iniyor...';
        }
        return back && s <= -FEET_T * DOWN;
    }
    function _stowBoom() {
        Object.assign(boomPose, STOW, { feet: 0 });
        _applyBoomPose();
        if (tech) tech.root.visible = false;
    }

    function triggerAction() {
        if (activeJob || state.isAnimating) return false;
        const stopped = Math.abs(vehicle.speed) < 1.5;

        if (state.activeVehicle === 'bus') {
            const stop = getTargetBusStop();
            const atStop = stop && stopped && Math.hypot(vehicle.pos.x - stop.laneX, vehicle.pos.z - stop.laneZ) < 10.5;
            if (atStop) {
                state.busDoorsOpen = true;
                if (typeof audio.playBusDoor === 'function') audio.playBusDoor(true);
                if (typeof audio.playBusChime === 'function') audio.playBusChime();
                activeJob = { kind: 'bus', target: stop, t: 0 };
                state.isAnimating = true;
                state.hazardsOn = true;
                const st = document.getElementById('status-msg');
                if (st) st.textContent = `🚌 ${stop.name}: Kapılar açıldı, yolcular inip biniyor...`;
                return true;
            }
            // Durak disinda da kapilar acilip kapanabilir (keyfi simulasyon)
            if (stopped) {
                state.busDoorsOpen = !state.busDoorsOpen;
                if (typeof audio.playBusDoor === 'function') audio.playBusDoor(state.busDoorsOpen);
                showCameraToast(state.busDoorsOpen ? '🚪 Otobüs Kapıları Açık' : '🚪 Otobüs Kapıları Kapalı');
                return true;
            }
            return false;
        }

        if (state.activeVehicle === 'asphalt') {
            if (state.weather === 2) {
                if (typeof showRadioToast === 'function') showRadioToast('❄️ Karlı havada sıcak asfalt yaması yapılamaz.');
                return true;
            }
            const hole = getNearestPothole(9.0);
            if (!hole || !stopped) return false;
            activeJob = { kind: 'asphalt', target: hole, t: 0 };
            state.isAnimating = true;
            state.hazardsOn = true;
            // 4 dubayi cukurun kosesine yerlestir
            [[-1.3, -1.1], [1.3, -1.1], [-1.3, 1.1], [1.3, 1.1]].forEach(([ox, oz], i) => {
                coneMeshes[i].position.set(hole.pos.x + ox, 0.04, hole.pos.z + oz);
                coneMeshes[i].visible = true;
            });
            if (typeof audio.playCompactor === 'function') audio.playCompactor(3.0);
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '🛣️ Dubalar dizildi! Sıcak asfalt yama dökülüp sıkıştırılıyor...';
            return true;
        }

        if (state.activeVehicle === 'bucket') {
            if (!stopped) return false;
            vehicle.speed = 0;
            const { lamp, plan } = getReachableLamp();
            if (!lamp) return false;
            if (!plan) {
                if (typeof showRadioToast === 'function') showRadioToast('💡 Sepet buradan yetişmiyor. Kaldırıma biraz daha yanaşın ya da birkaç metre ilerleyin.');
                return true;
            }
            activeJob = { kind: 'bucket', target: lamp, plan, t: 0, repaired: false, step: -1 };
            state.isAnimating = true;
            state.hazardsOn = true;
            const st = document.getElementById('status-msg');
            if (st) st.textContent = '💡 Hidrolik sepet arızalı sokak lambasına yükseliyor...';
            return true;
        }
        return false;
    }

    function update(dt, elapsed) {
        // Cukurlar karli havada gizli
        if (potholeGroup) potholeGroup.visible = (state.weather !== 2);

        // Arizali lambalar kirmizi yanip soner; tamir edilenler gece sari parlar
        const blink = Math.floor(elapsed * 4.5) % 2 === 0;
        for (let i = 0; i < faultyLamps.length; i++) {
            const l = faultyLamps[i];
            if (l.fixed) {
                l.orb.visible = (state.timeOfDay >= 1);
                l.mat.color.setHex(0xfff3b0);
            } else {
                l.orb.visible = (state.activeVehicle === 'bucket') || (state.timeOfDay >= 1);
                l.mat.color.setHex(blink ? 0xef4444 : 0x450a0a);
            }
        }

        // Otobus durak yer isaretcisi
        if (busStopMarker) {
            const stop = state.activeVehicle === 'bus' ? getTargetBusStop() : null;
            busStopMarker.visible = !!stop;
            if (stop) {
                busStopMarker.position.set(stop.laneX, 0.08, stop.laneZ);
                const sc = 1.0 + Math.sin(elapsed * 4.0) * 0.08;
                busStopMarker.scale.set(sc, sc, 1);
            }
        }

        // Otobus kapi kanatlari iceri katlanir
        const dTarget = (state.activeVehicle === 'bus' && state.busDoorsOpen) ? 1.0 : 0.0;
        blenderBus.doorAmt += (dTarget - blenderBus.doorAmt) * Math.min(1, dt * 4.5);
        blenderBus.doorLeaves.forEach(l => { l.node.rotation.y = l.dir * blenderBus.doorAmt * 1.48; });

        // Aktif is akisi
        if (!activeJob) return;
        activeJob.t += dt;

        if (activeJob.kind === 'bus') {
            if (activeJob.t >= 2.6) {
                state.busDoorsOpen = false;
                if (typeof audio.playBusDoor === 'function') audio.playBusDoor(false);
                const boarded = 2 + Math.floor(Math.random() * 4);
                state.busPassengersServed = (state.busPassengersServed || 0) + boarded;
                state.busStopsDone = (state.busStopsDone || 0) + 1;
                state.busNextStop = ((state.busNextStop || 0) + 1) % CityExtras.BUS_STOPS.length;
                const nextS = getTargetBusStop();
                activeJob = null;
                state.isAnimating = false;
                state.hazardsOn = false;
                if (typeof showRadioToast === 'function') {
                    showRadioToast(`🚌 +${boarded} yolcu bindi. Sonraki durak: ${nextS ? nextS.name : 'Merkez'}`);
                }
                if (typeof updateMissionUI === 'function') updateMissionUI();
            }
        } else if (activeJob.kind === 'asphalt') {
            if (Math.random() < dt * 7.0 && typeof makePuffSprite === 'function') {
                const p = makePuffSprite(0xcbd5e1, 0.30);
                p.position.set(activeJob.target.pos.x + (Math.random() - 0.5), 0.25, activeJob.target.pos.z + (Math.random() - 0.5));
                p.scale.setScalar(0.85); scene.add(p);
                dustPuffs.push({ mesh: p, life: 0, baseSize: 0.85, baseOpacity: 0.30 });
            }
            if (activeJob.t >= 3.2) {
                activeJob.target.patched = true;
                activeJob.target.mat.map = activeJob.target.patchTex;
                activeJob.target.mat.needsUpdate = true;
                coneMeshes.forEach(c => { c.visible = false; });
                state.potholesFixed = (state.potholesFixed || 0) + 1;
                activeJob = null;
                state.isAnimating = false;
                state.hazardsOn = false;
                if (typeof showRadioToast === 'function') {
                    showRadioToast(`🛣️ Asfalt yaması tamamlandı! (${state.potholesFixed}/${potholes.length})`, true);
                }
                if (typeof updateMissionUI === 'function') updateMissionUI();
            }
        } else if (activeJob.kind === 'bucket') {
            const done = _updateBucketJob(activeJob, elapsed);
            _applyBoomPose();
            if (done) {
                _stowBoom();
                state.lampsFixed = (state.lampsFixed || 0) + 1;
                activeJob = null;
                state.isAnimating = false;
                state.hazardsOn = false;
                if (typeof showRadioToast === 'function') {
                    showRadioToast(`💡 Aydınlatma onarımı tamamlandı! (${state.lampsFixed}/${faultyLamps.length})`, true);
                }
                if (typeof updateMissionUI === 'function') updateMissionUI();
            }
        }
    }

    function reset() {
        activeJob = null;
        _stowBoom();
        potholes.forEach(p => { p.patched = false; p.mat.map = p.holeTex; p.mat.needsUpdate = true; });
        faultyLamps.forEach(l => { l.fixed = false; });
        coneMeshes.forEach(c => { c.visible = false; });
        state.busNextStop = 0; state.busStopsDone = 0; state.busPassengersServed = 0; state.busDoorsOpen = false;
        state.potholesFixed = 0; state.lampsFixed = 0;
    }

    return {
        init, update, reset, triggerAction,
        getTargetBusStop, getNearestPothole, getNearestFaultyLamp, getReachableLamp, setTechnicianModel,
        potholes, faultyLamps
    };
})();
