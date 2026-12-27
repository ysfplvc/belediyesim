/**
 * ============================================================
 * 5D. FAZ 3: YAŞAYAN ŞEHİR & TÜRK BELEDİYESİ DOKUNUŞLARI
 *     - Tamamen rastgele belediye/dere/mahalle/durak kimliği & plaka
 *     - Döküm sahası & dere martıları (1 DC InstancedMesh)
 *     - Gece sokak lambası ışık haleleri (1 DC Points, 0 PointLight)
 *     - Vertex shader ile dalgalanan Türk Bayrağı & Belediye Flaması (1 DC)
 *     - Polis & Ambulans acil tepe lambaları (emissive toggle, 0 PointLight)
 *     - 7 Otobüs Durağı (harita panolu, Faz 4 otobüsü için ortak BUS_STOPS)
 *     - Tenteli Pazar / Manav Köşesi + akşam ekstra süpürülecek kalıntılar
 *     - Köprü dere tabelaları, mahalle/cadde tabelaları
 *     - Araç plaka & "DİKKAT ÇALIŞMA ARACI" arka şeritleri
 * ============================================================
 */
const CityExtras = (function () {
    // Faz 4 Belediye Otobusu'nun dogrudan kullanacagi 7 ortak durak (cadde kenarinda, kavsaklardan uzak)
    const BUS_STOPS = [
        { id: 0, x:   6.4, z:  24.0, rotY: -Math.PI / 2, roadAxis: 'ns', laneX:   3.1, laneZ:  24.0, name: '' },
        { id: 1, x:  -6.4, z: -72.0, rotY:  Math.PI / 2, roadAxis: 'ns', laneX:  -3.1, laneZ: -72.0, name: '' }, // Okul onu
        { id: 2, x:  41.6, z: -24.0, rotY:  Math.PI / 2, roadAxis: 'ns', laneX:  44.9, laneZ: -24.0, name: '' }, // Hastane batisi
        { id: 3, x:  24.0, z:   6.4, rotY:  Math.PI,     roadAxis: 'ew', laneX:  24.0, laneZ:   3.1, name: '' }, // Merkez
        { id: 4, x: -24.0, z:  54.4, rotY:  Math.PI,     roadAxis: 'ew', laneX: -24.0, laneZ:  51.1, name: '' }, // Akaryakit kuzeyi
        { id: 5, x:  72.0, z:  54.4, rotY:  Math.PI,     roadAxis: 'ew', laneX:  72.0, laneZ:  51.1, name: '' }, // Dogu mahalle
        { id: 6, x: -89.6, z:  24.0, rotY: -Math.PI / 2, roadAxis: 'ns', laneX: -92.9, laneZ:  24.0, name: '' }  // Bati bahceli evler
    ];

    const identity = {
        plate: '',
        cityName: '',
        riverName: '',
        districts: [],
        avenues: [],
        stopNames: []
    };

    const _gullState = { mesh: null, data: [], dummy: new THREE.Object3D(), wingU: { value: 0 } };
    const _flagUniforms = { uT: { value: 0 } };
    let _lampHaloPoints = null;
    let _strobeRedMat = null, _strobeBlueMat = null;
    let _marketTrashGroup = null;
    let _schoolBellCooldown = 0;
    const _plateMats = [];
    let _plateTex = null, _bannerTex = null;

    function _pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
    function _shuffle(arr) {
        const a = arr.slice();
        for (let i = a.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
        }
        return a;
    }

    function generateRandomPlate() {
        const code = String(1 + Math.floor(Math.random() * 81)).padStart(2, '0');
        const letters = 'ABCDEFGHJKLMNPRSTUVYZ';
        const lCount = Math.random() < 0.5 ? 2 : 3;
        let mid = '';
        for (let i = 0; i < lCount; i++) mid += letters[Math.floor(Math.random() * letters.length)];
        const num = lCount === 3
            ? String(10 + Math.floor(Math.random() * 89))
            : String(100 + Math.floor(Math.random() * 899));
        return `${code} ${mid} ${num}`;
    }

    function initIdentity() {
        const savedPlate = (typeof state !== 'undefined' && state.customPlate) ? state.customPlate.trim() : '';
        identity.plate = savedPlate || generateRandomPlate();
        if (typeof state !== 'undefined' && !state.customPlate) state.customPlate = identity.plate;

        const cityPre = ['Yeşil', 'Ak', 'Kızıl', 'Altın', 'Gök', 'Ulu', 'Yeni', 'Gül', 'Çam', 'Boz', 'Demir', 'Kar'];
        const citySuf = ['vadi', 'kent', 'ova', 'yurt', 'pınar', 'tepe', 'hisar', 'köy', 'bağ', 'dere', 'su', 'kaya'];
        identity.cityName = _pick(cityPre) + _pick(citySuf);

        const riverPre = ['Gümüş', 'Berrak', 'Taşlı', 'Soğuk', 'Çakıl', 'Kavak', 'Söğüt', 'Mavi', 'Durgun', 'Ak'];
        const riverSuf = [' Dere', ' Çayı', ' Suyu', ' Irmağı'];
        identity.riverName = _pick(riverPre) + _pick(riverSuf);

        const distPool = _shuffle([
            'Çınar Mah.', 'Kavaklık Mah.', 'Pınarbaşı Mah.', 'Bahçelievler',
            'Cumhuriyet Mah.', 'İstasyon Mah.', 'Yıldız Mah.', 'Güzeltepe Mah.',
            'Söğütlü Mah.', 'Kalealtı Mah.', 'Dereboyu Mah.', 'Güneşli Mah.'
        ]);
        identity.districts = distPool.slice(0, 6);

        const avePool = _shuffle([
            'Atatürk Cd.', 'Cumhuriyet Blv.', 'İstasyon Cd.', 'Dereboyu Cd.',
            'Hürriyet Cd.', 'Mimar Sinan Cd.', 'Fatih Cd.', 'Zafer Blv.'
        ]);
        identity.avenues = avePool.slice(0, 4);

        const stopPool = _shuffle([
            'Merkez Park', 'Okul Önü', 'Devlet Hastanesi', 'Çarşı Meydanı',
            'Güney Kavşak', 'Doğu Konutları', 'Dere Kenarı', 'Pazar Yeri', 'İstasyon Geçidi'
        ]);
        BUS_STOPS.forEach((s, i) => {
            s.name = i === 1 ? 'Okul Durağı' : (i === 2 ? 'Hastane Durağı' : stopPool[i % stopPool.length]);
            identity.stopNames.push(s.name);
        });
    }

    // --- 1. Plaka & Belediye Uyari Seridi Dokulari ---
    function _makePlateTex(plateStr) {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 64;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#f8fafc'; ctx.fillRect(0, 0, 256, 64);
        ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 6; ctx.strokeRect(3, 3, 250, 58);
        // TR mavi serit
        ctx.fillStyle = '#1d4ed8'; ctx.fillRect(6, 6, 34, 52);
        ctx.fillStyle = '#ffffff'; ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('TR', 23, 44);
        ctx.fillStyle = '#0f172a'; ctx.font = 'bold 34px ui-monospace, monospace';
        ctx.fillText(plateStr || '00 AAA 00', 146, 34, 200);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
    }

    function _makeMunicipalBannerTex() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 96;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#f59e0b'; ctx.fillRect(0, 0, 512, 96);
        // Sag ve sol capraz ikaz seritleri
        ctx.fillStyle = '#111827';
        for (let x = -24; x < 72; x += 22) {
            ctx.beginPath(); ctx.moveTo(x, 96); ctx.lineTo(x + 11, 96); ctx.lineTo(x + 28, 0); ctx.lineTo(x + 17, 0); ctx.closePath(); ctx.fill();
            ctx.beginPath(); ctx.moveTo(440 + x, 96); ctx.lineTo(451 + x, 96); ctx.lineTo(468 + x, 0); ctx.lineTo(457 + x, 0); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#0f172a'; ctx.fillRect(72, 6, 368, 84);
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3; ctx.strokeRect(76, 10, 360, 76);
        ctx.fillStyle = '#fef08a'; ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('DİKKAT ÇALIŞMA ARACI', 256, 36, 346);
        ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 17px sans-serif';
        ctx.fillText((identity.cityName || 'BELEDİYE').toUpperCase() + ' BELEDİYESİ • TEMİZ ŞEHİR', 256, 68, 346);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
        return t;
    }

    function refreshVehiclePlates(newPlate) {
        if (newPlate && newPlate.trim()) {
            identity.plate = newPlate.trim().toUpperCase().slice(0, 13);
        } else {
            identity.plate = generateRandomPlate();
        }
        if (typeof state !== 'undefined') state.customPlate = identity.plate;
        const old = _plateTex;
        _plateTex = _makePlateTex(identity.plate);
        _plateMats.forEach(m => { m.map = _plateTex; m.needsUpdate = true; });
        if (old) old.dispose();
        return identity.plate;
    }

    function attachVehicleBadges(vehicleKey, bodyGrp) {
        if (!bodyGrp) return;
        if (!identity.plate) initIdentity();
        if (!_plateTex) _plateTex = _makePlateTex(identity.plate);
        if (!_bannerTex) _bannerTex = _makeMunicipalBannerTex();

        const plateMat = new THREE.MeshStandardMaterial({ map: _plateTex, roughness: 0.38, metalness: 0.12 });
        _plateMats.push(plateMat);
        const bannerMat = new THREE.MeshStandardMaterial({ map: _bannerTex, roughness: 0.42, metalness: 0.1 });

        const pGeo = new THREE.PlaneGeometry(0.52, 0.125);
        const bGeo = new THREE.PlaneGeometry(1.52, 0.28);

        let fPos, rPos, banPos, banTilt = 0;
        let rearTarget = bodyGrp;
        if (vehicleKey === 'garbage') {
            fPos = [0, 0.56, 3.725];
            const tg = bodyGrp.getObjectByName('Tailgate_Hinge');
            if (tg) {
                rearTarget = tg;
                rPos = [0, 1.38 - tg.position.y, -3.60 - tg.position.z];
                banPos = [0, 2.86 - tg.position.y, -3.01 - tg.position.z];
                banTilt = 0.366;
            } else {
                rPos = [0, 1.38, -3.60];
                banPos = [0, 2.86, -3.01];
            }
        } else if (vehicleKey === 'sweeper') {
            fPos = [0, 0.53, 3.715];
            rPos = [0, 1.05, -2.775];
            banPos = [0, 2.54, -2.775];
        } else if (vehicleKey === 'snowplow') {
            fPos = [0, 1.24, 3.745];
            rPos = [0, 0.79, -3.085];
            banPos = [0, 1.80, -3.065];
        } else if (vehicleKey === 'bus') {
            fPos = [0, 0.54, 4.74];
            rPos = [0, 0.50, -4.725];
            banPos = null;                                   // "calisma araci" afisi yolcu otobusunde olmaz
        } else if (vehicleKey === 'asphalt') {
            fPos = [0, 0.54, 3.72];
            rPos = [-0.40, 0.84, -3.235];
            banPos = [0, 1.92, -3.030];
        } else if (vehicleKey === 'bucket') {
            fPos = [0, 0.54, 3.72];
            rPos = [0, 0.80, -3.10];
            banPos = [0, 1.235, -3.052];
        } else if (vehicleKey === 'fire') {
            fPos = [0, 0.54, 3.72];
            rPos = [0, 0.88, -3.40];
            banPos = null;                                   // arka panjurun ustu dolu
        } else if (vehicleKey === 'tow') {
            fPos = [0, 0.54, 3.72];
            rPos = null;                                     // arkada kayan yatak var
            banPos = null;
        } else {
            fPos = [0, 0.62, 3.72];
            rPos = [0, 0.90, -3.10];
            banPos = [0, 1.95, -3.10];
        }

        const fPlate = new THREE.Mesh(pGeo, plateMat);
        fPlate.name = 'Vehicle_Plate_F';
        fPlate.position.set(fPos[0], fPos[1], fPos[2]);
        bodyGrp.add(fPlate);

        if (rPos) {
            const rPlate = new THREE.Mesh(pGeo, plateMat);
            rPlate.name = 'Vehicle_Plate_R';
            rPlate.position.set(rPos[0], rPos[1], rPos[2]);
            rPlate.rotation.y = Math.PI;
            rearTarget.add(rPlate);
        }

        if (!banPos) return;
        const banner = new THREE.Mesh(bGeo, bannerMat);
        banner.name = 'Vehicle_Rear_Banner';
        banner.position.set(banPos[0], banPos[1], banPos[2]);
        banner.rotation.y = Math.PI;
        banner.rotation.x = -banTilt;
        rearTarget.add(banner);
    }

    // --- 2. Döküm Sahası & Dere Martıları (1 DC InstancedMesh + Vertex Kanat Çırpma!) ---
    function _buildSeagulls() {
        const count = 14;
        // Basit V-kanat kus geometrisi (6 ucgen, vertex shader ile kanat uclari cirpar)
        const pos = new Float32Array([
            // Govde seridi
             0.00, 0.00,  0.34,  -0.08, 0.00, -0.28,   0.08, 0.00, -0.28,
            // Sol kanat ic + uc
             0.06, 0.02,  0.14,   0.52, 0.06,  0.02,   0.06, 0.02, -0.14,
             0.52, 0.06,  0.02,   0.98, 0.00, -0.14,   0.06, 0.02, -0.14,
            // Sag kanat ic + uc
            -0.06, 0.02,  0.14,  -0.06, 0.02, -0.14,  -0.52, 0.06,  0.02,
            -0.52, 0.06,  0.02,  -0.06, 0.02, -0.14,  -0.98, 0.00, -0.14
        ]);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.computeVertexNormals();

        const phaseArr = new Float32Array(count);
        for (let i = 0; i < count; i++) phaseArr[i] = Math.random() * Math.PI * 2;
        geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phaseArr, 1));

        const mat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9, side: THREE.DoubleSide });
        mat.customProgramCacheKey = () => 'city_seagulls_v1';
        mat.onBeforeCompile = sh => {
            sh.uniforms.uWingT = _gullState.wingU;
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nattribute float aPhase;\nuniform float uWingT;')
                .replace('#include <begin_vertex>', `
                    #include <begin_vertex>
                    float _wingX = abs(transformed.x);
                    if (_wingX > 0.09) {
                        transformed.y += sin(uWingT * 5.8 + aPhase) * (_wingX * 0.42);
                    }
                `);
        };

        const im = new THREE.InstancedMesh(geo, mat, count);
        im.name = 'City_Seagulls';
        im.frustumCulled = false;
        scene.add(im);
        _gullState.mesh = im;

        for (let i = 0; i < count; i++) {
            const onLandfill = i < 8;
            _gullState.data.push({
                cx: onLandfill ? (156 + (Math.random() - 0.5) * 28) : (-48 + (Math.random() - 0.5) * 14),
                cz: onLandfill ? (-82 + (Math.random() - 0.5) * 24) : ((Math.random() - 0.5) * 150),
                rx: 10 + Math.random() * 14,
                rz: 9 + Math.random() * 14,
                baseY: (onLandfill ? 13 : 11) + Math.random() * 9,
                speed: (0.28 + Math.random() * 0.22) * (i % 2 === 0 ? 1 : -1),
                angle: Math.random() * Math.PI * 2,
                scale: 0.72 + Math.random() * 0.36
            });
        }
    }

    // --- 3. Gece Sokak Lambası Işık Haleleri (1 DC Points, 0 PointLight) ---
    function _buildStreetLampHalos(lampPositions) {
        if (!lampPositions || !lampPositions.length) return;
        const c = document.createElement('canvas');
        c.width = 64; c.height = 64;
        const x = c.getContext('2d');
        const g = x.createRadialGradient(32, 32, 2, 32, 32, 31);
        g.addColorStop(0.0, 'rgba(255, 240, 195, 0.92)');
        g.addColorStop(0.32, 'rgba(255, 210, 130, 0.44)');
        g.addColorStop(0.70, 'rgba(255, 180, 90, 0.12)');
        g.addColorStop(1.0, 'rgba(255, 170, 80, 0.0)');
        x.fillStyle = g; x.fillRect(0, 0, 64, 64);
        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding;

        const pts = new Float32Array(lampPositions.length * 3);
        lampPositions.forEach((p, i) => {
            const dir = p.rotY === 0 ? 1 : -1;
            pts[i * 3] = p.x + dir * 1.12;
            pts[i * 3 + 1] = 6.52;
            pts[i * 3 + 2] = p.z;
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pts, 3));
        _lampHaloPoints = new THREE.Points(
            geo,
            new THREE.PointsMaterial({
                map: tex, color: 0xffe4a8, size: 3.4,
                transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending,
                depthWrite: false, sizeAttenuation: true
            })
        );
        _lampHaloPoints.name = 'Street_Lamp_Halos';
        _lampHaloPoints.visible = false;
        scene.add(_lampHaloPoints);
    }

    // --- 4. Vertex Shader ile Dalgalanan Türk Bayrağı & Belediye Flaması (1 DC) ---
    function _buildWavingFlags() {
        const c = document.createElement('canvas');
        c.width = 512; c.height = 512;
        const x = c.getContext('2d');

        // Ust yari: Turk Bayragi
        x.fillStyle = '#e30a17'; x.fillRect(0, 0, 512, 256);
        x.fillStyle = '#ffffff'; x.beginPath(); x.arc(178, 128, 64, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#e30a17'; x.beginPath(); x.arc(194, 128, 51, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#ffffff'; x.beginPath();
        for (let i = 0; i < 5; i++) {
            const a = Math.PI + i * Math.PI * 4 / 5;
            x[i ? 'lineTo' : 'moveTo'](262 + Math.cos(a) * 32, 128 + Math.sin(a) * 32);
        }
        x.closePath(); x.fill();

        // Alt yari: Rastgele Belediye Flamasi
        const bgCols = ['#0f4c81', '#14532d', '#1e3a8a', '#0f766e'];
        x.fillStyle = _pick(bgCols); x.fillRect(0, 256, 512, 256);
        x.strokeStyle = '#fbbf24'; x.lineWidth = 10; x.strokeRect(12, 268, 488, 232);
        x.fillStyle = '#ffffff'; x.font = 'bold 42px sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText((identity.cityName || 'BELEDİYE').toUpperCase(), 256, 362, 460);
        x.fillStyle = '#fde047'; x.font = 'bold 28px sans-serif';
        x.fillText('BELEDİYESİ', 256, 424);

        const tex = new THREE.CanvasTexture(c);
        tex.encoding = THREE.sRGBEncoding; tex.anisotropy = 4;

        const poleParts = [];
        const flagParts = [];
        const spots = [
            { x: DEPOT_POS.x - 15.9, z: DEPOT_POS.z - 10.4, topHalf: true, h: 7.4 },
            { x: DEPOT_POS.x - 15.9, z: DEPOT_POS.z - 7.2, topHalf: false, h: 6.6 },
            { x: -24 - 12.2, z:  24 - 12.2, topHalf: true, h: 7.0 },
            { x:  24 + 12.2, z: -24 + 12.2, topHalf: false, h: 6.6 }
        ];

        spots.forEach(sp => {
            const pole = new THREE.CylinderGeometry(0.055, 0.085, sp.h, 8);
            pole.translate(sp.x, 0.24 + sp.h / 2, sp.z);
            poleParts.push(pole);
            addCircleCollider(sp.x, sp.z, 0.28, sp.h, false, true);

            const fg = new THREE.PlaneGeometry(2.2, 1.35, 10, 3);
            const uv = fg.attributes.uv;
            const pos = fg.attributes.position;
            const v0 = sp.topHalf ? 0.51 : 0.01, v1 = sp.topHalf ? 0.99 : 0.49;
            for (let i = 0; i < uv.count; i++) {
                // Direct wave weight stored in u = 0..1 (pinned at pole x = 0)
                const u = uv.getX(i), v = uv.getY(i);
                uv.setXY(i, u, v0 + (v1 - v0) * v);
                pos.setX(i, pos.getX(i) + 1.12); // x=0 direge sabitlenir
            }
            fg.translate(sp.x, 0.24 + sp.h - 0.72, sp.z);
            flagParts.push(fg);
        });

        const polesMesh = new THREE.Mesh(
            _mergeLocalGeos(poleParts),
            new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.32 })
        );
        polesMesh.castShadow = true;
        scene.add(polesMesh);

        const flagMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, side: THREE.DoubleSide });
        flagMat.customProgramCacheKey = () => 'waving_flags_v1';
        flagMat.onBeforeCompile = sh => {
            sh.uniforms.uFlagT = _flagUniforms.uT;
            sh.vertexShader = sh.vertexShader
                .replace('#include <common>', '#include <common>\nuniform float uFlagT;')
                .replace('#include <begin_vertex>', `
                    #include <begin_vertex>
                    float _pin = clamp(uv.x, 0.0, 1.0);
                    float _w = sin(uFlagT * 3.8 - _pin * 5.2 + transformed.y * 1.4) * 0.19 * _pin;
                    transformed.z += _w;
                    transformed.y += cos(uFlagT * 2.6 - _pin * 4.0) * 0.04 * _pin;
                `);
        };
        const flagsMesh = new THREE.Mesh(_mergeLocalGeos(flagParts), flagMat);
        flagsMesh.name = 'City_Waving_Flags';
        flagsMesh.castShadow = true;
        scene.add(flagsMesh);
    }

    // --- 5. Hastane Ambulansı & Polis Aracı Gece Tepe Lambaları (0 PointLight!) ---
    function _buildEmergencyStrobes() {
        _strobeRedMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff1e1e, emissiveIntensity: 0.0, roughness: 0.2 });
        _strobeBlueMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 0.0, roughness: 0.2 });

        const redParts = [], blueParts = [];
        const addBox = (arr, x, y, z, w, h, d) => {
            const g = new THREE.BoxGeometry(w, h, d);
            g.translate(x, y, z);
            arr.push(g);
        };
        // Polis Merkezi (-24, -24) devriye araci (-14.3, 1.88, -18.53)
        addBox(redParts, -14.62, 1.91, -18.53, 0.56, 0.14, 0.28);
        addBox(blueParts, -13.98, 1.91, -18.53, 0.56, 0.14, 0.28);
        // Hastane (72, -24) ambulansi (63.74, 3.04, -23.0)
        addBox(blueParts, 63.74, 3.07, -23.38, 0.36, 0.19, 0.72);
        addBox(redParts,  63.74, 3.07, -22.62, 0.36, 0.19, 0.72);

        const rMesh = new THREE.Mesh(_mergeLocalGeos(redParts), _strobeRedMat);
        const bMesh = new THREE.Mesh(_mergeLocalGeos(blueParts), _strobeBlueMat);
        rMesh.name = 'Emergency_Strobes_Red';
        bMesh.name = 'Emergency_Strobes_Blue';
        scene.add(rMesh, bMesh);
    }

    // --- 6. Otobüs Durakları + Sade Şehir Haritası Panoları (Faz 4 Hazır!) ---
    function _makeStopMapTex() {
        const c = document.createElement('canvas');
        c.width = 256; c.height = 320;
        const x = c.getContext('2d');
        x.fillStyle = '#0f172a'; x.fillRect(0, 0, 256, 320);
        x.fillStyle = '#0284c7'; x.fillRect(0, 0, 256, 46);
        x.fillStyle = '#ffffff'; x.font = 'bold 20px sans-serif';
        x.textAlign = 'center'; x.textBaseline = 'middle';
        x.fillText('ŞEHİR HAT HARİTASI', 128, 24);
        // Dere & tren hatti & 4x4 yol semasi
        x.fillStyle = '#0284c7'; x.fillRect(72, 62, 14, 210);
        x.strokeStyle = '#94a3b8'; x.lineWidth = 4; x.setLineDash([6, 4]);
        x.beginPath(); x.moveTo(22, 114); x.lineTo(234, 114); x.stroke(); x.setLineDash([]);
        x.strokeStyle = '#64748b'; x.lineWidth = 7;
        [44, 112, 162, 212].forEach(p => { x.beginPath(); x.moveTo(p, 64); x.lineTo(p, 268); x.stroke(); });
        [72, 152, 204, 256].forEach(p => { x.beginPath(); x.moveTo(24, p); x.lineTo(232, p); x.stroke(); });
        // Kirmizi otobus ring hatti
        x.strokeStyle = '#f59e0b'; x.lineWidth = 4;
        x.strokeRect(44, 72, 168, 184);
        x.fillStyle = '#e2e8f0'; x.font = 'bold 14px sans-serif';
        x.fillText((identity.cityName || 'BELEDİYE') + ' ULAŞIM', 128, 296);
        const t = new THREE.CanvasTexture(c);
        t.encoding = THREE.sRGBEncoding;
        return t;
    }

    function _buildBusStops() {
        const structParts = [];
        const glassParts = [];
        const mapParts = [];
        const mapTex = _makeStopMapTex();

        BUS_STOPS.forEach(st => {
            const m = new THREE.Matrix4().makeRotationY(st.rotY).setPosition(st.x, 0.24, st.z);
            const addC = (g, hex) => { g.applyMatrix4(m); structParts.push({ geo: g, hex }); };
            // Arka direkler, tavan ve bank
            [[-1.65, -0.55], [1.65, -0.55]].forEach(([px, pz]) => {
                const p = new THREE.BoxGeometry(0.12, 2.45, 0.12); p.translate(px, 1.22, pz); addC(p, 0x334155);
            });
            const roof = new THREE.BoxGeometry(3.8, 0.14, 1.55); roof.translate(0, 2.48, 0.05); addC(roof, 0x1e3a8a);
            const trim = new THREE.BoxGeometry(3.84, 0.08, 1.60); trim.translate(0, 2.38, 0.05); addC(trim, 0xf59e0b);
            const bench = new THREE.BoxGeometry(2.2, 0.08, 0.42); bench.translate(-0.2, 0.52, -0.22); addC(bench, 0x92400e);
            const pole = new THREE.CylinderGeometry(0.05, 0.05, 2.8, 8); pole.translate(2.05, 1.40, 0.35); addC(pole, 0x475569);
            const sign = new THREE.BoxGeometry(0.55, 0.55, 0.06); sign.translate(2.05, 2.65, 0.35); addC(sign, 0x0284c7);

            // Arka cam & sag reklam/harita panosu
            const backG = new THREE.BoxGeometry(3.15, 1.95, 0.05); backG.translate(0, 1.32, -0.55); backG.applyMatrix4(m);
            glassParts.push(backG);

            const mapG = new THREE.PlaneGeometry(0.92, 1.22);
            mapG.rotateY(-Math.PI / 2);
            mapG.translate(1.58, 1.35, 0.02);
            mapG.applyMatrix4(m);
            mapParts.push(mapG);

            addAABBCollider(st.x, st.z, 1.4, 1.4, 2.5, false, true);
        });

        const structMesh = new THREE.Mesh(
            _mergeColoredGeos(structParts),
            new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 })
        );
        structMesh.name = 'City_BusStops';
        structMesh.castShadow = true; structMesh.receiveShadow = true;
        scene.add(structMesh);

        const glassMesh = new THREE.Mesh(
            _mergeLocalGeos(glassParts),
            new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.32, roughness: 0.15, metalness: 0.2 })
        );
        scene.add(glassMesh);

        const mapMesh = new THREE.Mesh(
            _mergeLocalGeos(mapParts),
            new THREE.MeshStandardMaterial({ map: mapTex, roughness: 0.45, side: THREE.DoubleSide })
        );
        scene.add(mapMesh);
    }

    // --- 7. Pazar Yeri / Manav Köşesi (Park (-24, 24) Doğu Kenarı) ---
    function _buildMarketCorner() {
        const parts = [];
        const addBox = (x, y, z, w, h, d, hex, rz = 0) => {
            const g = new THREE.BoxGeometry(w, h, d);
            if (rz) g.rotateZ(rz);
            g.translate(x, 0.24 + y, z);
            parts.push({ geo: g, hex });
        };
        const produceCols = [0xdc2626, 0x16a34a, 0xeab308, 0xf97316, 0x9333ea];
        const tentCols = [0xb91c1c, 0x15803d, 0x1d4ed8, 0xd97706];
        const stallZs = [16.5, 20.3, 27.7, 31.5];
        const sx = -10.2; // x=0 caddesine bakan park kenari

        stallZs.forEach((sz, i) => {
            // Ahsap tezgah masasi + tente direkleri + egik renkli tente
            addBox(sx, 0.48, sz, 1.35, 0.86, 2.9, 0x78350f);
            [-1.35, 1.35].forEach(dz => {
                addBox(sx - 0.55, 1.18, sz + dz, 0.08, 2.36, 0.08, 0x475569);
                addBox(sx + 0.55, 1.05, sz + dz, 0.08, 2.10, 0.08, 0x475569);
            });
            addBox(sx + 0.06, 2.26, sz, 1.95, 0.08, 3.25, tentCols[i % tentCols.length], -0.22);
            // Meyve/sebze kasalari
            for (let k = -1; k <= 1; k++) {
                addBox(sx + 0.12, 1.02, sz + k * 0.85, 0.68, 0.24, 0.72, 0x92400e);
                addBox(sx + 0.12, 1.16, sz + k * 0.85, 0.58, 0.14, 0.60, produceCols[(i + k + 5) % produceCols.length]);
            }
            addAABBCollider(sx, sz, 1.6, 3.1, 2.3, false, true);
        });

        const marketMesh = new THREE.Mesh(
            _mergeColoredGeos(parts),
            new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78 })
        );
        marketMesh.name = 'City_Market_Corner';
        marketMesh.castShadow = true; marketMesh.receiveShadow = true;
        scene.add(marketMesh);

        // Aksamustu/Gece gorunen pazar kalintisi (karton/kasa & yaprak obekleri)
        const trParts = [];
        for (let i = 0; i < 16; i++) {
            const g = new THREE.BoxGeometry(0.32 + (i % 3) * 0.12, 0.12 + (i % 2) * 0.10, 0.26 + (i % 3) * 0.10);
            g.rotateY(i * 1.1);
            g.translate(-7.8 + (i % 3) * 0.65, 0.30, 15.2 + i * 1.12);
            trParts.push({ geo: g, hex: i % 2 === 0 ? 0xa16207 : 0x65a30d });
        }
        _marketTrashGroup = new THREE.Mesh(
            _mergeColoredGeos(trParts),
            new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
        );
        _marketTrashGroup.name = 'Market_Evening_Debris';
        _marketTrashGroup.visible = false;
        scene.add(_marketTrashGroup);
    }

    // --- 8. Köprü Dere İsim Tabelaları & Mahalle/Cadde Tabelaları (2 DC) ---
    function _buildStreetAndBridgeSigns() {
        const entries = [
            // 4 dere koprusu basinda dere ismi tabelasi
            { x: -41.5, z: -90.2, ry: 0,           title: identity.riverName, sub: 'KÖPRÜSÜ', bg: '#1e3a8a', fg: '#ffffff' },
            { x: -41.5, z:   5.8, ry: 0,           title: identity.riverName, sub: 'KÖPRÜSÜ', bg: '#1e3a8a', fg: '#ffffff' },
            { x: -41.5, z:  53.8, ry: 0,           title: identity.riverName, sub: 'KÖPRÜSÜ', bg: '#1e3a8a', fg: '#ffffff' },
            { x: -41.5, z:  90.2, ry: Math.PI,     title: identity.riverName, sub: 'KÖPRÜSÜ', bg: '#1e3a8a', fg: '#ffffff' },
            // Ana kavsaklarda rastgele mahalle & cadde tabelalari
            { x:   6.8, z:   6.8, ry: -Math.PI / 4, title: identity.avenues[0], sub: identity.districts[0], bg: '#14532d', fg: '#fef08a' },
            { x:  41.2, z:  41.2, ry:  Math.PI * 0.75, title: identity.avenues[1], sub: identity.districts[1], bg: '#14532d', fg: '#fef08a' },
            { x: -89.2, z:  -6.8, ry:  Math.PI / 4, title: identity.avenues[2], sub: identity.districts[2], bg: '#14532d', fg: '#fef08a' },
            { x:  89.2, z: -89.2, ry: -Math.PI * 0.75, title: identity.avenues[3], sub: identity.districts[3], bg: '#14532d', fg: '#fef08a' }
        ];

        // 8 tabela tek 1024x512 atlasta birlestirilir (4x2 hucre)
        const c = document.createElement('canvas');
        c.width = 1024; c.height = 512;
        const ctx = c.getContext('2d');
        entries.forEach((e, i) => {
            const cx = (i % 4) * 256, cy = Math.floor(i / 4) * 256;
            ctx.fillStyle = e.bg; ctx.fillRect(cx + 4, cy + 4, 248, 248);
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.strokeRect(cx + 12, cy + 12, 232, 232);
            ctx.fillStyle = e.fg; ctx.font = 'bold 28px sans-serif';
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(e.title, cx + 128, cy + 104, 214);
            ctx.fillStyle = '#e2e8f0'; ctx.font = 'bold 20px sans-serif';
            ctx.fillText(e.sub, cx + 128, cy + 162, 214);
        });
        const atlasTex = new THREE.CanvasTexture(c);
        atlasTex.encoding = THREE.sRGBEncoding; atlasTex.anisotropy = 4;

        const poleParts = [], boardParts = [];
        entries.forEach((e, i) => {
            const p = new THREE.CylinderGeometry(0.045, 0.05, 2.7, 6);
            p.translate(e.x, 0.24 + 1.35, e.z);
            poleParts.push(p);

            const col = i % 4, row = Math.floor(i / 4);
            const u0 = col / 4 + 0.004, u1 = (col + 1) / 4 - 0.004;
            const v0 = 1 - (row + 1) / 2 + 0.008, v1 = 1 - row / 2 - 0.008;
            const b = new THREE.PlaneGeometry(1.18, 0.72);
            const uv = b.attributes.uv;
            for (let k = 0; k < uv.count; k++) uv.setXY(k, u0 + (u1 - u0) * uv.getX(k), v0 + (v1 - v0) * uv.getY(k));
            b.rotateY(e.ry);
            b.translate(e.x, 0.24 + 2.55, e.z);
            boardParts.push(b);
        });

        scene.add(new THREE.Mesh(
            _mergeLocalGeos(poleParts),
            new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.4 })
        ));
        scene.add(new THREE.Mesh(
            _mergeLocalGeos(boardParts),
            new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.45, side: THREE.DoubleSide })
        ));
    }

    // --- 9. Okul Önü Gündüz Bekleyen Yayalar ---
    let _schoolKids = [];
    function _buildSchoolStudents() {
        const spots = [
            [-8.4, -71.5, 0.6], [-8.8, -69.8, -0.4], [-7.9, -70.6, 1.2], [-9.2, -72.8, 0.2]
        ];
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
        spots.forEach(([sx, sz, ry], i) => {
            const g = new THREE.Group();
            const cols = [0x1d4ed8, 0x0f766e, 0xb45309, 0x991b1b];
            const b1 = new THREE.CylinderGeometry(0.13, 0.12, 0.48, 8); b1.translate(0, 0.82, 0);
            const b2 = new THREE.CylinderGeometry(0.11, 0.10, 0.55, 8); b2.translate(0, 0.30, 0);
            const hd = new THREE.SphereGeometry(0.10, 8, 8); hd.translate(0, 1.18, 0);
            const bag = new THREE.BoxGeometry(0.22, 0.28, 0.12); bag.translate(0, 0.84, -0.14);
            const m = new THREE.Mesh(_mergeColoredGeos([
                { geo: b1, hex: cols[i % cols.length] },
                { geo: b2, hex: 0x1e293b },
                { geo: hd, hex: 0xdca57d },
                { geo: bag, hex: 0xf59e0b }
            ]), mat);
            g.add(m);
            g.position.set(sx, 0.24, sz);
            g.rotation.y = ry;
            scene.add(g);
            _schoolKids.push({ group: g, baseY: 0.24, phase: i * 1.4 });
        });
    }

    function build(lampPositions) {
        initIdentity();
        _buildSeagulls();
        _buildStreetLampHalos(lampPositions);
        _buildWavingFlags();
        _buildEmergencyStrobes();
        _buildBusStops();
        _buildMarketCorner();
        _buildStreetAndBridgeSigns();
        _buildSchoolStudents();
    }

    function update(dt, elapsed) {
        const tod = state.timeOfDay || 0;
        const w = state.weather || 0;

        // 1. Bayrak dalgalanmasi
        _flagUniforms.uT.value = (elapsed % 2000);

        // 2. Martilar (gece veya siddetli yagista gizli)
        if (_gullState.mesh) {
            const showGulls = (tod !== 2 && w !== 1);
            _gullState.mesh.visible = showGulls;
            if (showGulls) {
                _gullState.wingU.value = elapsed;
                const d = _gullState.dummy;
                for (let i = 0; i < _gullState.data.length; i++) {
                    const g = _gullState.data[i];
                    g.angle += g.speed * dt;
                    const x = g.cx + Math.cos(g.angle) * g.rx;
                    const z = g.cz + Math.sin(g.angle) * g.rz;
                    const y = g.baseY + Math.sin(elapsed * 0.9 + i) * 1.1;
                    const dx = -Math.sin(g.angle) * g.rx * g.speed;
                    const dz =  Math.cos(g.angle) * g.rz * g.speed;
                    d.position.set(x, y, z);
                    d.rotation.set(0, Math.atan2(dx, dz), -Math.sign(g.speed) * 0.22);
                    d.scale.setScalar(g.scale);
                    d.updateMatrix();
                    _gullState.mesh.setMatrixAt(i, d.matrix);
                }
                _gullState.mesh.instanceMatrix.needsUpdate = true;
            }
        }

        // 3. Gece sokak lambasi isik haleleri
        if (_lampHaloPoints) {
            _lampHaloPoints.visible = (tod >= 1);
            if (tod >= 1) _lampHaloPoints.material.opacity = tod === 2 ? 0.78 : 0.42;
        }

        // 4. Polis & Ambulans acil tepe lambalari (gece / aksamustu donusumlu cakar)
        if (_strobeRedMat && _strobeBlueMat) {
            const active = (tod >= 1) || (Math.floor(elapsed / 18) % 3 === 0);
            if (active) {
                const phase = Math.floor(elapsed * 7.5) % 2;
                _strobeRedMat.emissiveIntensity = phase === 0 ? 3.2 : 0.15;
                _strobeBlueMat.emissiveIntensity = phase === 1 ? 3.2 : 0.15;
            } else {
                _strobeRedMat.emissiveIntensity = 0.0;
                _strobeBlueMat.emissiveIntensity = 0.0;
            }
        }

        // 5. Pazar yeri aksam kalintilari (aksamustu/gece ve karsiz havada gorunur)
        if (_marketTrashGroup) {
            _marketTrashGroup.visible = (tod >= 1 && w !== 2);
        }

        // 6. Okul onu gunduz yayalari & hafif teneffus zili
        const showKids = (tod === 0 && state.pedestriansEnabled);
        for (let i = 0; i < _schoolKids.length; i++) {
            const k = _schoolKids[i];
            k.group.visible = showKids;
            if (showKids) k.group.position.y = k.baseY + Math.abs(Math.sin(elapsed * 2.2 + k.phase)) * 0.03;
        }
        if (_schoolBellCooldown > 0) _schoolBellCooldown -= dt;
        if (tod === 0 && _schoolBellCooldown <= 0 && typeof vehicle !== 'undefined') {
            const dSchool = Math.hypot(vehicle.pos.x + 24, vehicle.pos.z + 72);
            if (dSchool < 34) {
                _schoolBellCooldown = 28.0;
                if (typeof audio !== 'undefined' && typeof audio.playSchoolBell === 'function') {
                    audio.playSchoolBell(dSchool);
                }
            }
        }
    }

    return {
        BUS_STOPS,
        identity,
        build,
        update,
        attachVehicleBadges,
        refreshVehiclePlates,
        generateRandomPlate
    };
})();
