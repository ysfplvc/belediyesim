/**
 * ============================================================
 * 6C. BLENDER KOKPITI (assets/cockpit/cockpit.glb)
 *     - Modeli yukler, kodla cizilen eski kabinin yerine koyar (yuklenemezse eskisi kalir)
 *     - Isik: Blender'da islenen golge dokusu + camlardan giren gunes (hafif, tek shader)
 *     - ETS2 tarzi serbest bakis: surukle = bak, tekerlek = yakinlas, sag tus = basi kaydir
 *     - Surucunun basi olmayan govdesi (cockpit_driver.glb): ayni isik, kollar direksiyonla doner
 * Model ureticisi: blender/build_cockpit.py + blender/build_driver.py
 * ============================================================
 */

const cockpitGLB = { loaded: false, u: null, decalMat: null, domeMat: null, ptoMat: null, tachoTick: -1 };

// Model olculeri (build_cockpit.py ile ayni)
const COCKPIT_WS = { x: 1.07, y0: 1.70, y1: 2.64, slope: 0.136 };
const COCKPIT_LIGHT_RANGE = 3.0;

// Malzemeler: c=renk, g=parlaklik, s=yansima yumusakligi, m=metal, d=doku kanali (gren, orgu, kapitone), k=doku sikligi, a=doku gucu
const COCKPIT_MATS = {
    CK_Dark:        { c: 0x4b4e53, g: 0.55, s: 0.45, m: 0, d: [1, 0, 0], k: 6.0, a: 0.30 },
    CK_Light:       { c: 0xa3a19b, g: 0.35, s: 0.50, m: 0, d: [1, 0, 0], k: 6.0, a: 0.10 },
    CK_Headliner:   { c: 0xaaa9a5, g: 0.00, s: 0.60, m: 0, d: [0, 1, 0], k: 9.0, a: 0.12 },
    CK_Fabric:      { c: 0x44474c, g: 0.10, s: 0.60, m: 0, d: [0, 1, 0], k: 8.0, a: 0.75 },
    CK_FabricLight: { c: 0x9a978f, g: 0.05, s: 0.60, m: 0, d: [0, 0, 1], k: 5.2, a: 0.85 },
    CK_Floor:       { c: 0x5d5a54, g: 0.10, s: 0.60, m: 0, d: [0.5, 0.5, 0], k: 4.0, a: 0.60 },
    CK_Rubber:      { c: 0x3c3f44, g: 0.65, s: 0.40, m: 0, d: [1, 0, 0], k: 8.0, a: 0.22 },
    CK_Gloss:       { c: 0x0f1114, g: 1.00, s: 0.10, m: 0, d: [0, 0, 0], k: 1.0, a: 0.00 },
    CK_Metal:       { c: 0xa9adb2, g: 1.00, s: 0.30, m: 1, d: [0, 0, 0], k: 1.0, a: 0.00 },
    CK_Red:         { c: 0xb3241c, g: 0.70, s: 0.30, m: 0, d: [0, 0, 0], k: 1.0, a: 0.00 },
    CK_Yellow:      { c: 0xd9a514, g: 0.70, s: 0.30, m: 0, d: [0, 0, 0], k: 1.0, a: 0.00 }
};

const _COCKPIT_VERT = `
    uniform mat4 uCabInv;
    #ifdef BAKED
        attribute vec2 uv2;
        varying vec2 vUv2;
    #endif
    #ifdef DRIVER
        attribute vec4 aLight;
        varying vec3 vLight;
        #include <skinning_pars_vertex>
    #endif
    varying vec2 vUvD;
    varying vec3 vP;
    varying vec3 vN;
    void main() {
        mat4 toCab = uCabInv * modelMatrix;
        #ifdef DRIVER
            #include <skinbase_vertex>
            #include <beginnormal_vertex>
            #include <skinnormal_vertex>
            #include <begin_vertex>
            #include <skinning_vertex>
            vLight = aLight.rgb;
        #else
            vec3 transformed = position, objectNormal = normal;
        #endif
        vP = (toCab * vec4(transformed, 1.0)).xyz;
        vN = mat3(toCab) * objectNormal;
        vUvD = uv;
        #ifdef BAKED
            vUv2 = uv2;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
    }`;

const _COCKPIT_FRAG = `
    uniform vec3 uColor, uDetailCh, uEye, uAmb, uSunDir, uSunCol, uSky, uGround, uGlow, uDomeGlow;
    uniform float uGloss, uSoft, uMetal, uDetailK, uDetailA;
    uniform sampler2D uDetail, uLight;
    #ifdef BAKED
        varying vec2 vUv2;
    #endif
    #ifdef DRIVER
        uniform sampler2D uMap, uNormalMap;
        varying vec3 vLight;
    #endif
    varying vec2 vUvD;
    varying vec3 vP;
    varying vec3 vN;

    float band(float v, float a, float b, float s) {
        return smoothstep(a - s, a + s, v) * (1.0 - smoothstep(b - s, b + s, v));
    }
    // p noktasindan d yonune giden isin bir camdan disari cikiyor mu? (0..1)
    float throughWindow(vec3 p, vec3 d, float s) {
        float w = 0.0;
        float den = d.z + ${COCKPIT_WS.slope} * d.y;
        if (den > 0.001) {
            float t = (3.56 - ${COCKPIT_WS.slope} * (p.y - 1.56) - p.z) / den;
            vec3 h = p + d * t;
            w = step(0.0, t) * band(h.x, -${COCKPIT_WS.x.toFixed(2)}, ${COCKPIT_WS.x.toFixed(2)}, s) * band(h.y, ${COCKPIT_WS.y0.toFixed(2)}, ${COCKPIT_WS.y1.toFixed(2)}, s);
        }
        if (abs(d.x) > 0.001) {
            float t = (sign(d.x) * 1.10 - p.x) / d.x;
            vec3 h = p + d * t;
            w = max(w, step(0.0, t) * band(h.z, 2.06, 3.30, s) * band(h.y, 1.735, 2.56, s));
        }
        return w;
    }
    void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(uEye - vP);
        vec3 base = uColor;
        #ifdef DRIVER
            base = texture2D(uMap, vUvD).rgb;
            base = mix(base * 0.0773993808, pow(base * 0.9478672986 + 0.0521327014, vec3(2.4)), step(0.04045, base));
            // Kabin malzemeleri gibi: koyu kumas golgede simsiyah kalmasin, ten asiri doygunlasmasin
            base = pow(mix(vec3(dot(base, vec3(0.2126, 0.7152, 0.0722))), base, 0.86), vec3(0.87)) + 0.008;
            // Kumas kivrimlari: teget uzayi ekran turevlerinden
            vec3 q0 = dFdx(vP), q1 = dFdy(vP);
            vec2 s0 = dFdx(vUvD), s1 = dFdy(vUvD);
            float ds = s0.x * s1.y - s1.x * s0.y;
            if (abs(ds) > 1e-12) {
                vec3 T = (q0 * s1.y - q1 * s0.y) * sign(ds), B = (q1 * s0.x - q0 * s1.x) * sign(ds);
                float il = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20));
                vec3 nm = texture2D(uNormalMap, vUvD).xyz * 2.0 - 1.0;
                N = normalize(T * il * nm.x + B * il * nm.y + N * max(nm.z, 0.2));
            }
        #endif
        if (uDetailA > 0.0) {
            float d = dot(texture2D(uDetail, vUvD * uDetailK).rgb, uDetailCh);
            base *= 1.0 + (d - 0.5) * uDetailA;
        }
        #ifdef BAKED
            vec3 L = texture2D(uLight, vUv2).rgb;
            L = L * L * ${COCKPIT_LIGHT_RANGE.toFixed(1)};
            L = L / (1.0 + 0.75 * L) + 0.015;   // cam kenarlarini patlatmadan golgeleri ac
        #elif defined(DRIVER)
            vec3 L = vLight * vLight * ${COCKPIT_LIGHT_RANGE.toFixed(1)};
            L = L / (1.0 + 0.75 * L) + 0.015;
        #else
            vec3 L = vec3(0.75);
        #endif
        float occ = clamp(dot(L, vec3(0.333)) * 3.0, 0.0, 1.0);

        vec3 light = L * uAmb;
        float sn = dot(N, uSunDir);
        if (sn > 0.0) light += uSunCol * sn * occ * throughWindow(vP, uSunDir, 0.018);
        // Gece: gosterge ve navigasyon ekraninin yumusak isigi
        vec3 g1 = vec3(0.50, 1.82, 3.02) - vP, g2 = vec3(-0.08, 1.74, 2.84) - vP;
        float a1 = dot(g1, g1), a2 = dot(g2, g2);
        light += uGlow * (max(dot(N, g1) / sqrt(a1 + 1e-4), 0.0) / (1.0 + 14.0 * a1)
                        + 0.7 * max(dot(N, g2) / sqrt(a2 + 1e-4), 0.0) / (1.0 + 14.0 * a2)) * (0.35 + 0.65 * occ);
        // Kabin tavan lambasi (0 PointLight, yumusak sicak ic aydinlatma)
        vec3 gDome = vec3(0.0, 2.66, 2.75) - vP;
        float aDome = dot(gDome, gDome);
        light += uDomeGlow * (0.28 + 0.72 * max(dot(N, gDome) / sqrt(aDome + 1e-4), 0.0)) / (1.0 + 1.45 * aDome);

        vec3 col = base * light * (1.0 - 0.75 * uMetal);

        // Parlak yuzeylerde camlarin yansimasi
        if (uGloss > 0.0) {
            vec3 Rf = reflect(-V, N);
            float win = throughWindow(vP, Rf, 0.02 + uSoft);
            float fr = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 5.0);
            vec3 F = mix(vec3(0.04 + 0.55 * fr * (1.0 - uSoft)), base, uMetal);
            vec3 env = mix(uAmb * 0.16, mix(uGround, uSky, smoothstep(-0.05, 0.12, Rf.y)), win);
            col += F * env * uGloss * (0.35 + 0.65 * occ);
        }
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <encodings_fragment>
    }`;

// ------------------------------------------------------------------------------------------
// Dugme simgeleri (8x2 atlas; siralama build_cockpit.py icindeki IC ile ayni)
// ------------------------------------------------------------------------------------------
function _buildCockpitIconAtlas() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 128;
    const x = c.getContext('2d');
    x.strokeStyle = x.fillStyle = '#ffffff';
    x.lineWidth = 5; x.lineCap = x.lineJoin = 'round';
    const line = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
    const arc = (cx, cy, r, a = 0, b = Math.PI * 2) => { x.beginPath(); x.arc(cx, cy, r, a, b); x.stroke(); };
    const lamp = () => { x.beginPath(); x.moveTo(30, 14); x.quadraticCurveTo(54, 32, 30, 50); x.closePath(); x.stroke(); };
    const icons = [
        () => { lamp(); [18, 32, 46].forEach(y => line(20, y, 8, y)); },                          // far
        () => { lamp(); [18, 32, 46].forEach(y => line(20, y, 8, y + 5)); line(14, 12, 14, 54); }, // sis
        () => { line(32, 11, 55, 51, 9, 51, 32, 11); line(32, 27, 44, 44, 20, 44, 32, 27); },      // dortlu
        () => { x.beginPath(); x.arc(32, 40, 13, Math.PI, 0); x.stroke(); line(13, 48, 51, 48); line(32, 18, 32, 11); line(16, 24, 11, 19); line(48, 24, 53, 19); }, // tepe
        () => { arc(32, 32, 11); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; line(32 + 15 * Math.cos(a), 32 + 15 * Math.sin(a), 32 + 21 * Math.cos(a), 32 + 21 * Math.sin(a)); } }, // pto
        () => { line(9, 50, 55, 50); line(14, 42, 46, 18, 54, 28, 34, 42); },                      // damper
        () => { [18, 32, 46].forEach(u => { x.beginPath(); x.moveTo(u, 50); x.bezierCurveTo(u - 10, 38, u + 10, 26, u, 13); x.stroke(); }); }, // isitma
        () => { for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; line(32 - 20 * Math.cos(a), 32 - 20 * Math.sin(a), 32 + 20 * Math.cos(a), 32 + 20 * Math.sin(a)); } }, // klima
        () => { x.strokeRect(13, 14, 38, 36); line(32, 24, 32, 41); line(25, 34, 32, 41, 39, 34); }, // cam
        () => { x.strokeRect(17, 30, 30, 22); arc(32, 28, 10, Math.PI, 0); },                       // kilit
        () => { x.strokeRect(12, 16, 30, 32); line(42, 32, 54, 32); },                              // ayna
        () => { for (let i = 0; i < 3; i++) { x.save(); x.translate(32, 32); x.rotate(i * Math.PI * 2 / 3); x.beginPath(); x.ellipse(0, -12, 6, 11, 0.4, 0, Math.PI * 2); x.stroke(); x.restore(); } }, // fan
        () => { line(12, 26, 22, 26, 34, 14, 34, 50, 22, 38, 12, 38, 12, 26); arc(34, 32, 15, -0.8, 0.8); }, // ses
        () => { x.beginPath(); x.moveTo(17, 14); x.quadraticCurveTo(16, 48, 50, 47); x.stroke(); line(17, 14, 25, 25); line(50, 47, 39, 39); }, // tel
        () => { line(14, 32, 50, 32); line(32, 14, 32, 50); },                                      // arti
        () => { line(14, 32, 50, 32); }                                                              // eksi
    ];
    icons.forEach((fn, i) => { x.save(); x.translate((i % 8) * 64, Math.floor(i / 8) * 64); fn(); x.restore(); });
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
}

// Aynalar kapaliyken (FPS icin) duz siyah yerine sabit bir ufuk goruntusu
function _buildIdleMirrorTexture() {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 128;
    const x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 128);
    [[0, '#8fa9c0'], [0.40, '#c3ced6'], [0.47, '#8a9490'], [0.54, '#6c7270'], [1, '#4b5054']].forEach(s => g.addColorStop(s[0], s[1]));
    x.fillStyle = g; x.fillRect(0, 0, 32, 128);
    const t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding;
    return t;
}

function _drawTachograph() {
    const now = new Date(), m = now.getHours() * 60 + now.getMinutes();
    if (m === cockpitGLB.tachoTick || !cockpitGLB.tachoCtx) return;
    cockpitGLB.tachoTick = m;
    const x = cockpitGLB.tachoCtx;
    x.fillStyle = '#0a1a14'; x.fillRect(0, 0, 256, 52);
    x.fillStyle = '#8ef0b0'; x.textBaseline = 'middle';
    x.font = 'bold 34px ui-monospace, monospace'; x.textAlign = 'left';
    x.fillText(String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), 12, 28);
    x.font = 'bold 20px ui-monospace, monospace'; x.textAlign = 'right';
    x.fillText('TAKOGRAF', 246, 28);
    cockpitGLB.tachoTex.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------
// Yukleme ve oyuna baglama
// ------------------------------------------------------------------------------------------
function loadBlenderCockpit() {
    if (!THREE.GLTFLoader || !cockpitInteriorGroup) return;
    const texLoader = new THREE.TextureLoader();
    const loadTex = url => new Promise((ok, fail) => texLoader.load(url, ok, undefined, fail));
    const loadGlb = url => new Promise((ok, fail) => new THREE.GLTFLoader().load(url, ok, undefined, fail));
    Promise.all([
        loadGlb('assets/cockpit/cockpit.glb?m=2'),
        loadTex('assets/cockpit/cockpit_light.jpg?m=2'),
        loadTex('assets/cockpit/cockpit_detail.png'),
        loadGlb('assets/cockpit/cockpit_driver.glb?m=1').catch(e => { console.warn('Kokpit sürücüsü yüklenemedi:', e); return null; })
    ]).then(([gltf, light, detail, driver]) => {
        light.flipY = false;
        light.anisotropy = 4;
        detail.wrapS = detail.wrapT = THREE.RepeatWrapping;
        detail.anisotropy = 8;
        _installBlenderCockpit(gltf.scene, light, detail);
        if (driver) _installCockpitDriver(driver);
        console.log('Blender Kokpit (assets/cockpit/cockpit.glb) başarıyla yüklendi.');
    }).catch(err => {
        console.warn('Blender kokpiti yüklenemedi, eski kabin kullanılıyor:', err);
    });
}

// Basi olmayan surucu govdesi: kabinle ayni isik uniform'lari, Blender'da islenen isik koselerinde (COLOR_0)
function _installCockpitDriver(gltf) {
    let mesh = null;
    gltf.scene.traverse(o => { if (o.isSkinnedMesh) mesh = o; });
    if (!mesh) return;
    const src = mesh.material;
    mesh.geometry.setAttribute('aLight', mesh.geometry.attributes.color);
    mesh.geometry.deleteAttribute('color');
    src.map.encoding = THREE.LinearEncoding;          // sRGB cevrimi shader icinde
    src.map.anisotropy = 4;
    mesh.material = new THREE.ShaderMaterial({
        name: 'CK_Driver', vertexShader: _COCKPIT_VERT, fragmentShader: _COCKPIT_FRAG,
        defines: { DRIVER: 1 }, skinning: true, extensions: { derivatives: true },
        uniforms: Object.assign({
            uColor: { value: new THREE.Color(1, 1, 1) }, uGloss: { value: 0.10 }, uSoft: { value: 0.60 }, uMetal: { value: 0 },
            uDetailCh: { value: new THREE.Vector3(0, 1, 0) }, uDetailK: { value: 1 }, uDetailA: { value: 0 },
            uMap: { value: src.map }, uNormalMap: { value: src.normalMap }
        }, cockpitGLB.u)
    });
    mesh.castShadow = mesh.receiveShadow = false;
    mesh.frustumCulled = false;
    if (!createSteerRig(gltf)) return;
    gltf.scene.name = 'Cockpit_Driver';
    cockpitInteriorGroup.getObjectByName('Blender_Cockpit').add(gltf.scene);
}

function _installBlenderCockpit(root, light, detail) {
    const v3 = () => ({ value: new THREE.Vector3() });
    const u = cockpitGLB.u = {
        uLight: { value: light }, uDetail: { value: detail },
        uCabInv: { value: new THREE.Matrix4() },
        uEye: v3(), uAmb: v3(), uSunDir: v3(), uSunCol: v3(), uSky: v3(), uGround: v3(), uGlow: v3(), uDomeGlow: v3()
    };
    const cache = {};
    const cabMat = (name, baked) => {
        const key = name + baked;
        if (cache[key]) return cache[key];
        const p = COCKPIT_MATS[name] || COCKPIT_MATS.CK_Dark;
        return (cache[key] = new THREE.ShaderMaterial({
            name, vertexShader: _COCKPIT_VERT, fragmentShader: _COCKPIT_FRAG,
            defines: baked ? { BAKED: 1 } : {},
            uniforms: Object.assign({
                uColor: { value: new THREE.Color(p.c).convertSRGBToLinear() },
                uGloss: { value: p.g }, uSoft: { value: p.s }, uMetal: { value: p.m },
                uDetailCh: { value: new THREE.Vector3(...p.d) }, uDetailK: { value: p.k }, uDetailA: { value: p.a }
            }, u)
        }));
    };
    const basic = o => new THREE.MeshBasicMaterial(o);

    // Eski kabini gizle (cam uzerindeki yagmur/kar katmani yeni cama tasinir)
    const old = cockpitInteriorGroup.children.slice();
    old.forEach(c => { if (c !== windshieldWeatherMesh) c.visible = false; });

    // Ekranlarda Blender UV'si ters V kullanir: canvas dokulari icin geri cevir
    const isPanel = n => /^(Screen_|Mirror_|Btn_|Decals|Dome_)/.test(n);
    const node = {};
    root.updateMatrixWorld(true);
    root.traverse(o => {
        if (!o.isMesh) return;
        if (isPanel(o.name)) {
            const uv = o.geometry.attributes.uv;
            for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
            node[o.name] = o;
        } else {
            o.material = cabMat(o.material.name, !!o.geometry.attributes.uv2);
        }
        o.castShadow = o.receiveShadow = false;
        o.frustumCulled = false;
    });

    // Gostergeler ve ekranlar
    node.Screen_Cluster.material = basic({ map: Tex.dashTex });
    node.Screen_Nav.material = basic({ map: Tex.gpsTex });
    node.Screen_Keypad.material = basic({ map: Tex.allisonKeypad });
    node.Screen_Phone.material = basic({ map: Tex.phoneTex });
    const tc = document.createElement('canvas');
    tc.width = 256; tc.height = 52;
    cockpitGLB.tachoCtx = tc.getContext('2d');
    cockpitGLB.tachoTex = new THREE.CanvasTexture(tc);
    cockpitGLB.tachoTex.encoding = THREE.sRGBEncoding;
    node.Screen_Tacho.material = basic({ map: cockpitGLB.tachoTex });
    _drawTachograph();
    node.Dome_Light.material = cockpitGLB.domeMat = basic({ color: 0xffe9c2 });

    // Canli dugmeler
    node.Btn_Hazard.material = cockpitSwitchMats.hazard;
    node.Btn_Beacon.material = cockpitSwitchMats.beacon;
    node.Btn_Lights.material = cockpitSwitchMats.lights;
    node.Btn_PTO.material = cockpitGLB.ptoMat = basic({ color: 0x14532d });
    node.Decals.material = cockpitGLB.decalMat = basic({ map: _buildCockpitIconAtlas(), transparent: true, depthWrite: false });
    node.Decals.renderOrder = 2;

    // Aynalar + geri gorus ekrani
    if (rearMirrorRT && leftMirrorRT && rightMirrorRT) {
        const idle = cockpitGLB.idleMirrorMat = basic({ map: _buildIdleMirrorTexture() });
        rearMirrorRT.setSize(384, 192);
        [[leftMirrorRT, leftMirrorCamera], [rightMirrorRT, rightMirrorCamera]].forEach(([rt, cam]) => {
            rt.setSize(480, 600);
            cam.fov = 58; cam.aspect = 480 / 600;
            cam.updateProjectionMatrix();
        });
        const mk = (mesh, rt, off) => {
            mesh.userData.liveMat = basic({ map: rt.texture });
            mesh.userData.offMat = off;
            return mesh;
        };
        cockpitMirrorScreens = [
            mk(node.Screen_Rear, rearMirrorRT, null),
            mk(node.Mirror_Main_L, leftMirrorRT, idle), mk(node.Mirror_Wide_L, leftMirrorRT, idle),
            mk(node.Mirror_Main_R, rightMirrorRT, idle), mk(node.Mirror_Wide_R, rightMirrorRT, idle)
        ];
        node.Screen_RearOverlay.material = basic({ map: Tex.backupOverlay, transparent: true, depthWrite: false });
        node.Screen_RearOverlay.renderOrder = 2;
        cockpitMirrorOverlays = [node.Screen_RearOverlay];
        if (typeof applyMirrorState === 'function') applyMirrorState();
    }

    // Silecekler: model konumu tasiyici gruba, donme (rotation.z) silecegin kendisine
    const wsH = COCKPIT_WS.y1 - COCKPIT_WS.y0;
    cockpitWipers = [
        { n: 'Wiper_R', x: -0.86, r0: 0.17, r1: 0.87, sw: 1.42 },
        { n: 'Wiper_L', x: 0.14, r0: 0.19, r1: 0.89, sw: 1.60 }
    ].map((cfg, idx) => {
        const w = root.getObjectByName(cfg.n);
        const carrier = new THREE.Group();
        carrier.position.copy(w.position);
        carrier.quaternion.copy(w.quaternion);
        w.position.set(0, 0, 0);
        w.rotation.set(0, 0, 0.02);
        w.userData = { baseZ: 0.02, sweepMax: cfg.sw, pivotX: cfg.x, pivotY: carrier.position.y, rMin: cfg.r0, rMax: cfg.r1, phaseOff: idx * 0.06 };
        root.add(carrier);
        carrier.add(w);
        return w;
    });

    // Yagmur / kar katmani yeni on cama
    if (windshieldWeatherMesh) {
        const w = COCKPIT_WS.x * 2 + 0.02;
        windshieldWeatherMesh.geometry.dispose();
        windshieldWeatherMesh.geometry = new THREE.PlaneGeometry(w, wsH * Math.hypot(1, COCKPIT_WS.slope));
        const ym = (COCKPIT_WS.y0 + COCKPIT_WS.y1) / 2;
        windshieldWeatherMesh.position.set(0, ym, 3.56 - COCKPIT_WS.slope * (ym - 1.56));
        windshieldWeatherMesh.rotation.set(-Math.atan(COCKPIT_WS.slope), Math.PI, 0);
        windshieldWeatherMesh.renderOrder = 3;
        _wsGlass.w = w; _wsGlass.y0 = COCKPIT_WS.y0; _wsGlass.h = wsH;
    }

    // Sol (+X) & Sag (-X) yan kapi camlari yagmur/kar katmani (paylasilan tek doku, sadece kokpit + yagista acik!)
    if (typeof Tex !== 'undefined' && Tex.sideWeatherTex) {
        sideWindowWeatherMeshes = [];
        const sideW = 1.24, sideH = 0.825;
        const sideY = 2.1475, sideZ = 2.68;
        const sideMat = new THREE.MeshBasicMaterial({
            map: Tex.sideWeatherTex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        // Sol cam (surucu tarafi, x = +1.092): UV X terslenir ki u=0 her iki camda da ON (+Z) olsun!
        const leftGeo = new THREE.PlaneGeometry(sideW, sideH);
        const luv = leftGeo.attributes.uv;
        for (let i = 0; i < luv.count; i++) luv.setX(i, 1.0 - luv.getX(i));
        const leftWin = new THREE.Mesh(leftGeo, sideMat);
        leftWin.name = 'Side_Window_Weather_L';
        leftWin.position.set(1.092, sideY, sideZ);
        leftWin.rotation.y = -Math.PI / 2;
        leftWin.renderOrder = 3;
        leftWin.frustumCulled = false;
        leftWin.visible = (state.weather > 0);
        root.add(leftWin);

        // Sag cam (yolcu tarafi, x = -1.092)
        const rightGeo = new THREE.PlaneGeometry(sideW, sideH);
        const rightWin = new THREE.Mesh(rightGeo, sideMat);
        rightWin.name = 'Side_Window_Weather_R';
        rightWin.position.set(-1.092, sideY, sideZ);
        rightWin.rotation.y = Math.PI / 2;
        rightWin.renderOrder = 3;
        rightWin.frustumCulled = false;
        rightWin.visible = (state.weather > 0);
        root.add(rightWin);

        sideWindowWeatherMeshes.push(leftWin, rightWin);
    }

    _buildCabComfort(root);

    // Direksiyon: fizik kodu rotation.z ile dondurur
    const wheel = root.getObjectByName('Steering_Wheel');
    wheel.rotation.order = 'XYZ';
    steeringWheel = wheel;

    // Sallanan nazar boncugu kabin susu (1 hafif mesh, surucunun onunu kapatmadan orta ustte)
    const charmPivot = new THREE.Group();
    charmPivot.name = 'Cab_Charm_Pivot';
    charmPivot.position.set(0.0, 2.63, 3.24);
    const cord = new THREE.Mesh(
        new THREE.CylinderGeometry(0.0022, 0.0022, 0.11, 6),
        new THREE.MeshBasicMaterial({ color: 0x1e293b })
    );
    cord.position.y = -0.055;
    charmPivot.add(cord);
    const bead = new THREE.Mesh(
        new THREE.CircleGeometry(0.032, 18),
        new THREE.MeshBasicMaterial({
            map: (typeof Tex !== 'undefined' && Tex.nazarCharm) ? Tex.nazarCharm : null,
            color: 0xffffff,
            transparent: true,
            side: THREE.DoubleSide
        })
    );
    bead.position.y = -0.125;
    charmPivot.add(bead);
    root.add(charmPivot);
    cockpitGLB.charmPivot = charmPivot;

    root.name = 'Blender_Cockpit';
    cockpitInteriorGroup.add(root);
    cockpitGLB.loaded = true;
}

// Yan camlar (surucununki kapinin icine iner), tavan LED seridi ve radyonun kucuk ekrani
const SIDE_PANE = { w: 1.24, h: 0.825, y: 2.1475, z: 2.68, x: 1.096, travel: 0.80 };
function _buildCabComfort(root) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 170;
    const x = c.getContext('2d');
    x.fillStyle = 'rgba(150, 196, 190, 0.14)'; x.fillRect(0, 0, 256, 170);          // yesilimsi cam
    [[20, 34], [70, 10], [150, 46], [214, 8]].forEach(([a, b]) => {                    // egik gokyuzu yansimasi
        const g = x.createLinearGradient(a, 0, a + b, 0);
        g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(0.5, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0.05)');
        x.fillStyle = g;
        x.beginPath(); x.moveTo(a, 0); x.lineTo(a + b, 0); x.lineTo(a + b - 46, 170); x.lineTo(a - 46, 170); x.fill();
    });
    x.fillStyle = 'rgba(214, 244, 238, 0.85)'; x.fillRect(0, 0, 256, 4);              // camin parlak ust kenari
    x.fillStyle = 'rgba(40, 70, 66, 0.55)'; x.fillRect(0, 4, 256, 3);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    const mat = cockpitGLB.paneMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const geo = new THREE.PlaneGeometry(SIDE_PANE.w, SIDE_PANE.h);
    [1, -1].forEach(s => {
        const p = new THREE.Mesh(geo, mat);
        p.name = s > 0 ? 'Side_Pane_L' : 'Side_Pane_R';
        p.position.set(s * SIDE_PANE.x, SIDE_PANE.y, SIDE_PANE.z);
        p.rotation.y = -s * Math.PI / 2;
        p.renderOrder = 2;
        p.frustumCulled = false;
        root.add(p);
        if (s > 0) cockpitGLB.driverPane = p;
    });

    // On cam ustunde iki parca LED serit: surucunun gozunun onunde, yandigi hemen gorulur
    const housing = new THREE.MeshBasicMaterial({ color: 0x2a2d31 });
    const led = cockpitGLB.ledMat = new THREE.MeshBasicMaterial({ color: 0x8b8b84 });
    const y = 2.655, z = 3.56 - COCKPIT_WS.slope * (y - 1.56) - 0.045;
    [-0.56, 0.56].forEach(cx => {
        const h = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.040, 0.030), housing);
        const l = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.022, 0.012), led);
        h.position.set(cx, y, z); l.position.set(cx, y, z - 0.018);
        h.frustumCulled = l.frustumCulled = false;
        root.add(h, l);
    });
    cockpitGLB.housingMat = housing;

    // Tavan rafindaki radyonun ekrani: navigasyon dokusunun radyo seridini paylasir
    const rg = new THREE.PlaneGeometry(0.20, 0.028), uv = rg.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) > 0.5 ? 1 - 206 / 320 : 1 - 268 / 320);
    const scr = cockpitGLB.radioScreen = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: Tex.gpsTex }));
    scr.position.set(0.52, 2.771, 2.858);
    scr.rotation.set(-0.105, Math.PI, 0, 'YXZ');
    scr.visible = false;
    scr.frustumCulled = false;
    root.add(scr);
}

function _updateCabComfort(tod) {
    const open = state.windowOpenAmt || 0, dy = -open * SIDE_PANE.travel;
    cockpitGLB.driverPane.position.y = SIDE_PANE.y + dy;
    if (sideWindowWeatherMeshes[0]) sideWindowWeatherMeshes[0].position.y = SIDE_PANE.y + dy;
    cockpitGLB.paneMat.color.setHex(tod === 2 ? 0x46586a : (tod === 1 ? 0xd8b79c : 0xffffff));
    cockpitGLB.ledMat.color.setHex(state.domeLightOn ? 0xfff1cf : (tod === 2 ? 0x1d2126 : 0x8b8b84));
    cockpitGLB.housingMat.color.setHex(tod === 2 ? 0x0c0e11 : 0x2a2d31);
    cockpitGLB.radioScreen.visible = !!state.radioOn;
}

// ------------------------------------------------------------------------------------------
// Isik: gunduz / aksamustu / gece + hava durumu (her karede, sadece kokpit kamerasinda)
// ------------------------------------------------------------------------------------------
const _ckRot = new THREE.Matrix4();
const COCKPIT_TOD = [
    { amb: [1.20, 1.21, 1.22], sky: [0.95, 1.05, 1.18], ground: [0.34, 0.34, 0.33], glow: 0.00, icon: 0xc3c9cf, dome: 0xcfcabd, sun: 1.0 },
    { amb: [0.92, 0.76, 0.64], sky: [1.05, 0.78, 0.58], ground: [0.26, 0.21, 0.18], glow: 0.35, icon: 0xffc58a, dome: 0xd8c9ae, sun: 0.9 },
    { amb: [0.20, 0.235, 0.31], sky: [0.10, 0.13, 0.20], ground: [0.07, 0.07, 0.07], glow: 1.70, icon: 0xff9d5c, dome: 0x6b6250, sun: 0.10 }
];

function updateBlenderCockpit() {
    if (!cockpitGLB.loaded) return;
    const u = cockpitGLB.u;
    const m = COCKPIT_TOD[state.timeOfDay] || COCKPIT_TOD[0];
    const wet = state.weather > 0;
    const k = wet ? 0.80 : 1.0;
    u.uAmb.value.fromArray(m.amb).multiplyScalar(k);
    u.uSky.value.fromArray(m.sky).multiplyScalar(k);
    u.uGround.value.fromArray(m.ground).multiplyScalar(state.weather === 2 ? 1.9 : k);
    u.uGlow.value.set(0.55, 0.80, 1.0).multiplyScalar(m.glow);

    u.uCabInv.value.copy(cockpitInteriorGroup.matrixWorld).invert();
    u.uEye.value.copy(camera.position).applyMatrix4(u.uCabInv.value);
    if (sunLight) {
        _ckRot.extractRotation(u.uCabInv.value);
        u.uSunDir.value.copy(sunLight.position).sub(sunLight.target.position).normalize().applyMatrix4(_ckRot);
        const s = sunLight.intensity * m.sun * (wet ? 0.08 : 0.42);
        u.uSunCol.value.set(sunLight.color.r, sunLight.color.g, sunLight.color.b).multiplyScalar(s);
    }
    cockpitGLB.decalMat.color.setHex(m.icon);
    const domeVal = state.domeLightOn ? (state.timeOfDay === 2 ? 1.9 : 1.5) : 0.0;
    u.uDomeGlow.value.set(1.0, 0.88, 0.68).multiplyScalar(domeVal);
    cockpitGLB.domeMat.color.setHex(state.domeLightOn ? 0xfff3c4 : m.dome);

    _updateCabComfort(state.timeOfDay);
    const ptoOn = state.sweeperActive || state.isAnimating || (state.activeVehicle === 'snowplow' && state.plowDown);
    cockpitGLB.ptoMat.color.setHex(ptoOn ? 0x22c55e : 0x14532d);
    if (cockpitGLB.idleMirrorMat) cockpitGLB.idleMirrorMat.color.setRGB(m.sky[0] * 0.85, m.sky[1] * 0.85, m.sky[2] * 0.85);
    _drawTachograph();
    const glassTint = state.timeOfDay === 2
        ? (state.weather === 2 ? 0x86a0be : 0x90a8c2)
        : (state.timeOfDay === 1 ? 0xffe0c4 : 0xffffff);
    if (typeof windshieldWeatherMesh !== 'undefined' && windshieldWeatherMesh && windshieldWeatherMesh.material) {
        windshieldWeatherMesh.material.color.setHex(glassTint);
    }
    if (typeof sideWindowWeatherMeshes !== 'undefined' && sideWindowWeatherMeshes.length > 0 && sideWindowWeatherMeshes[0].material) {
        sideWindowWeatherMeshes[0].material.color.setHex(glassTint);
    }
}

// ------------------------------------------------------------------------------------------
// ETS2 tarzi serbest bakis
// ------------------------------------------------------------------------------------------
const cockpitLook = {
    yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0,          // yumusatilmis
    tYaw: 0, tPitch: 0, tZoom: 1, tPanX: 0, tPanY: 0,     // hedef
    near: 0.10                                            // kameranin yakin kesme uzakligi
};
const COCKPIT_LOOK_LIMIT = { yaw: 2.75, down: -1.05, up: 0.85, zoomMin: 0.42 };

function resetCockpitLook(instant) {
    const c = cockpitLook;
    c.tYaw = c.tPitch = c.tPanX = c.tPanY = 0; c.tZoom = 1;
    if (instant) { c.yaw = c.pitch = c.panX = c.panY = 0; c.zoom = 1; }
}

function _clampCockpitLook() {
    const c = cockpitLook, L = COCKPIT_LOOK_LIMIT;
    c.tYaw = Math.max(-L.yaw, Math.min(L.yaw, c.tYaw));
    c.tPitch = Math.max(L.down, Math.min(L.up, c.tPitch));
    c.tZoom = Math.max(L.zoomMin, Math.min(1, c.tZoom));
    c.tPanX = Math.max(-1.25, Math.min(0.35, c.tPanX));
    c.tPanY = Math.max(-0.45, Math.min(0.25, c.tPanY));
}

// Goz, surucunun govdesinin/yakasinin icine giremez: alcak koltukta ya da asagi bakinca one kayar
// (yan koltuga dogru kaydirinca serbest). Olculer cockpit_driver.glb govdesinden.
const DRIVER_BODY = { x: 0.50, chestY: 1.93, chestZ: 2.31, chestR: 0.250, neckY: 2.07, neckZ: 2.28, neckR: 0.215, half: 0.20, minY: 1.86 };
function _clearDriverBody(eye) {
    if (steerRigs.length === 0) return;
    const b = DRIVER_BODY;
    const dx = Math.max(0, Math.abs(eye.x - b.x) - b.half);
    if (dx < 0.24) eye.y = Math.max(eye.y, b.minY - dx * 0.6);
    const dc = Math.max(0, eye.y - b.chestY), dn = eye.y - b.neckY;
    const c2 = b.chestR * b.chestR - dc * dc - dx * dx, n2 = b.neckR * b.neckR - dn * dn - dx * dx;
    const need = Math.max(c2 > 0 ? b.chestZ + Math.sqrt(c2) : 0, n2 > 0 ? b.neckZ + Math.sqrt(n2) : 0);
    if (eye.z < need) eye.z = need;
}

// Goz konumu ve bakis noktasini kabin koordinatinda hesaplar (eye/look yerinde guncellenir)
function computeCockpitView(dt, eye, look, shakeY) {
    const c = cockpitLook;
    _clampCockpitLook();
    const k = 1 - Math.exp(-dt * 13);
    c.yaw += (c.tYaw - c.yaw) * k;
    c.pitch += (c.tPitch - c.pitch) * k;
    c.zoom += (c.tZoom - c.zoom) * k;
    c.panX += (c.tPanX - c.panX) * k;
    c.panY += (c.tPanY - c.panY) * k;

    const seat = (typeof state.cameraHeightOffset === 'number') ? state.cameraHeightOffset : 0.18;
    const yaw = c.yaw - 0.045, pitch = c.pitch - 0.205;
    // Bas dogal olarak bakilan yone kayar: yana -> cama, arkaya -> koltuktan disari, asagi -> one
    const side = Math.sign(c.yaw), ay = Math.abs(c.yaw);
    const back = Math.min(1, Math.max(0, (ay - 1.2) / 1.3));
    const seatY = Math.max(1.72, Math.min(2.62, 2.30 + (seat - 0.18) * 0.75 + c.panY));
    // Alcak koltukta goz omuz hizasindadir: yana egilme kapanir ki kendi kolunun icine girmesin
    const free = Math.max(0, Math.min(1, (seatY - 2.04) / 0.18));
    const lean = free * 0.15 * Math.sin(Math.min(ay, Math.PI / 2)) + free * 0.12 * back * back * (3 - 2 * back);
    eye.set(
        Math.max(-0.88, Math.min(0.88, 0.50 + c.panX + side * lean)),
        seatY + shakeY,
        2.33 + 0.10 * Math.sin(Math.min(ay, Math.PI / 2)) * (1 - back) + 0.16 * Math.max(0, -c.pitch) + 0.10 * back
    );
    _clearDriverBody(eye);
    // Kol/omuz goze yakinken yakin kesme duzlemi kisalir (kollar kesit vermez); ileri bakista uzak derinlik hassas kalir
    if (seatY < 2.22 || ay > 0.75) c.near = 0.045;
    else if (seatY > 2.26 && ay < 0.60) c.near = 0.10;
    const cp = Math.cos(pitch) * 12;
    look.set(eye.x + Math.sin(yaw) * cp, eye.y - shakeY * 0.5 + Math.sin(pitch) * 12, eye.z + Math.cos(yaw) * cp);
}

function bindCockpitLook() {
    if (!renderer || !renderer.domElement) return;
    const canvas = renderer.domElement;
    const active = () => {
        if (!cockpitGLB.loaded || state.cameraMode !== 3 || state.isAnimating) return false;
        const sm = document.getElementById('settings-modal');
        return !(sm && !sm.classList.contains('hidden'));
    };
    const c = cockpitLook;
    // Ekran boyutundan ve yakinlastirmadan bagimsiz ayni his
    const turn = (dx, dy, gain) => {
        const g = gain * c.zoom / Math.max(320, window.innerHeight);
        c.tYaw += dx * g; c.tPitch += dy * g;
        _clampCockpitLook();
    };
    const slide = (dx, dy) => { c.tPanX += dx * 0.0016; c.tPanY += dy * 0.0016; _clampCockpitLook(); };

    let btn = -1, lx = 0, ly = 0;
    canvas.addEventListener('mousedown', e => {
        if (e.target !== canvas || !active() || (e.button !== 0 && e.button !== 2)) return;
        btn = e.button; lx = e.clientX; ly = e.clientY;
        canvas.style.cursor = 'grabbing';
    });
    window.addEventListener('mousemove', e => {
        if (btn < 0) return;
        if (!active()) { btn = -1; canvas.style.cursor = ''; return; }
        const dx = e.clientX - lx, dy = e.clientY - ly;
        lx = e.clientX; ly = e.clientY;
        // Fare ETS2 gibi: saga it = saga bak, yukari it = yukari bak (dokunmatikte ise goruntuyu tutup cekersin)
        if (btn === 2) slide(-dx, -dy); else turn(-dx, -dy, 2.1);
    });
    const release = () => { if (btn >= 0) { btn = -1; canvas.style.cursor = ''; } };
    window.addEventListener('mouseup', release);
    window.addEventListener('blur', release);
    canvas.addEventListener('contextmenu', e => { if (active()) e.preventDefault(); });
    canvas.addEventListener('dblclick', () => { if (active()) resetCockpitLook(false); });
    canvas.addEventListener('wheel', e => {
        if (e.target !== canvas || !active()) return;
        e.preventDefault();
        c.tZoom *= Math.exp(Math.sign(e.deltaY) * 0.12);
        _clampCockpitLook();
    }, { passive: false });

    // Dokunmatik: tek parmak = bak, iki parmak = yakinlas + basi kaydir, cift dokunus = one don
    // (yalnizca 3D alanda baslayan dokunuslar; GAZ/FREN/direksiyon tuslari etkilenmez)
    let pinch = null, lastTap = 0, moved = 0;
    const read = e => {
        const t = e.targetTouches;
        if (t.length >= 2) return { n: 2, x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2, d: Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) };
        return t.length ? { n: 1, x: t[0].clientX, y: t[0].clientY, d: 0 } : null;
    };
    canvas.addEventListener('touchstart', e => {
        if (!active()) return;
        pinch = read(e);
        if (pinch && pinch.n === 1) moved = 0;
    }, { passive: true });
    canvas.addEventListener('touchmove', e => {
        if (!pinch || !active()) return;
        e.preventDefault();
        const p = read(e);
        if (p && p.n === pinch.n) {
            const dx = p.x - pinch.x, dy = p.y - pinch.y;
            moved += Math.abs(dx) + Math.abs(dy);
            if (p.n === 1) turn(dx, dy, 2.6);
            else {
                slide(dx, dy);
                if (p.d > 10 && pinch.d > 10) c.tZoom *= pinch.d / p.d;
                _clampCockpitLook();
            }
        }
        pinch = p;
    }, { passive: false });
    canvas.addEventListener('touchend', e => {
        if (!active()) { pinch = null; return; }
        if (!e.targetTouches.length && moved < 12) {
            const now = performance.now();
            if (now - lastTap < 320) resetCockpitLook(false);
            lastTap = now;
        }
        pinch = read(e);
    }, { passive: true });
    canvas.addEventListener('touchcancel', () => { pinch = null; }, { passive: true });
}

function updateCabCharm() {
    if (!cockpitGLB.charmPivot || typeof vehicle === 'undefined') return;
    cockpitGLB.charmPivot.rotation.z = vehicle.charmRoll || 0;
    cockpitGLB.charmPivot.rotation.x = vehicle.charmPitch || 0;
}
