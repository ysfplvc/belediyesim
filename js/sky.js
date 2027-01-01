/**
 * ============================================================
 * 4. SKY DOME, SUN DISC, PMREM ENVMAP, STARS & TIME OF DAY
 *    0: Gündüz  |  1: Akşamüstü (Golden Hour)  |  2: Gece
 * ============================================================
 */
let skyDomeMesh = null;
let skyStarPoints = null;
let sunDiscMesh = null;
let sunHaloMesh = null;
let cloudMatRef = null;
let cloudDomeHigh = null, cloudDomeLow = null;
let hemiLightRef = null;

const TIME_MODES = [
    {
        // Balanced warm-sunlight / cool-shadow contrast (cinematic ~27 deg sun, ACES exposure 1.02)
        label: 'Gündüz', icon: '☀️',
        bg: 0x9ab5cc, fog: 0xc4ccd4, fogDens: 0.0020,
        sunColor: 0xfff3e0, sunInt: 1.42, sunPos: [72, 46, -52],
        hemiSky: 0x8fb7e3, hemiGround: 0x524c44, hemiInt: 0.54,
        cloudCol: 0xf0ebe4, exposure: 1.02,
        stops: ['#285488', '#5e8cb8', '#b8c4cf', '#e2dcd2'],
        envGround: '#433f39',
        sunDiscCol: 0xfff4dc, sunDiscOpacity: 0.94,
        bloomThreshold: 0.94, bloomStrength: 0.16, bloomRadius: 0.42,
        stars: false, lampsOn: false, winGlow: 0.0
    },
    {
        // Rich dramatic Golden Hour sunset
        label: 'Akşamüstü', icon: '🌅',
        bg: 0xb9724f, fog: 0xba7855, fogDens: 0.0026,
        sunColor: 0xff9447, sunInt: 1.48, sunPos: [-92, 20, -36],
        hemiSky: 0xd19479, hemiGround: 0x382e34, hemiInt: 0.44,
        cloudCol: 0xe3a884, exposure: 1.04,
        stops: ['#22305a', '#693e66', '#c6664b', '#eab072'],
        envGround: '#322624',
        sunDiscCol: 0xffb36b, sunDiscOpacity: 0.95,
        bloomThreshold: 0.84, bloomStrength: 0.26, bloomRadius: 0.50,
        stars: false, lampsOn: true, winGlow: 0.65
    },
    {
        // Deep crisp indigo-navy night with glowing lamps & warm windows
        label: 'Gece', icon: '🌙',
        bg: 0x081120, fog: 0x0b1526, fogDens: 0.0031,
        sunColor: 0x7ca2d6, sunInt: 0.40, sunPos: [-58, 62, -48],
        hemiSky: 0x1d345c, hemiGround: 0x0f141b, hemiInt: 0.30,
        cloudCol: 0x19253a, exposure: 1.08,
        stops: ['#030710', '#0a1528', '#112039', '#1a2c47'],
        envGround: '#0d121a',
        sunDiscCol: 0xdce8fa, sunDiscOpacity: 0.78,
        bloomThreshold: 0.70, bloomStrength: 0.38, bloomRadius: 0.55,
        stars: true, lampsOn: true, winGlow: 1.35
    }
];

function _makeSkyTex(stops, envGround) {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, stops[0]);
    g.addColorStop(0.32, stops[1]);
    g.addColorStop(0.49, stops[2]);
    g.addColorStop(0.56, stops[3]);
    g.addColorStop(0.68, envGround || stops[3]);
    g.addColorStop(1.0, envGround || stops[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
}

function _makeSunHaloTex() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0.0, 'rgba(255,248,225,1.0)');
    g.addColorStop(0.22, 'rgba(255,214,155,0.55)');
    g.addColorStop(0.6, 'rgba(255,180,105,0.14)');
    g.addColorStop(1.0, 'rgba(255,180,105,0.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
}

function updateEnvironmentMap(mode, isSnow) {
    if (!pmremGenerator || !renderer) return;
    try {
        const envScene = new THREE.Scene();
        const stops = (isSnow && state.timeOfDay === 0)
            ? ['#356091', '#7ea4c9', '#c6d5e3', '#dce6f0']
            : mode.stops;
        const groundCol = (isSnow && state.timeOfDay !== 2) ? '#78899c' : mode.envGround;
        const envTex = _makeSkyTex(stops, groundCol);
        const envSphere = new THREE.Mesh(
            new THREE.SphereGeometry(40, 20, 14),
            new THREE.MeshBasicMaterial({ map: envTex, side: THREE.BackSide })
        );
        envScene.add(envSphere);

        // Bright sun/moon disc + soft atmospheric sky bounce baked into PMREM for crisp glass, slush & paint IBL!
        const sDir = new THREE.Vector3(mode.sunPos[0], mode.sunPos[1], mode.sunPos[2]).normalize();
        const sSpot = new THREE.Mesh(
            new THREE.SphereGeometry(3.8, 12, 8),
            new THREE.MeshBasicMaterial({ color: mode.sunDiscCol })
        );
        sSpot.position.copy(sDir).multiplyScalar(32);
        envScene.add(sSpot);

        const skyBounce = new THREE.Mesh(
            new THREE.PlaneGeometry(24, 14),
            new THREE.MeshBasicMaterial({ color: state.timeOfDay === 2 ? 0x1c2f4f : 0xcde2f8, side: THREE.DoubleSide })
        );
        skyBounce.position.set(-sDir.x * 26, 16, -sDir.z * 26);
        skyBounce.lookAt(0, 0, 0);
        envScene.add(skyBounce);

        const nextRT = pmremGenerator.fromScene(envScene, 0.03);
        if (currentEnvRT) currentEnvRT.dispose();
        currentEnvRT = nextRT;
        scene.environment = (state.graphicsQuality === 'low') ? null : currentEnvRT.texture;
        envTex.dispose();
        envSphere.geometry.dispose();
        envSphere.material.dispose();
        sSpot.geometry.dispose();
        sSpot.material.dispose();
        skyBounce.geometry.dispose();
        skyBounce.material.dispose();
    } catch (e) {}
}

function _makeSoftCloudTex(seedOffset, coverage = 1.0) {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);

    // Deterministic pseudo-random helper for clean reproducible cloud banks
    let s = 1337 + seedOffset * 97;
    const rnd = () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
    };

    const puffCount = Math.round(74 * coverage);
    for (let i = 0; i < puffCount; i++) {
        const cx = rnd() * 512;
        const cy = 22 + rnd() * 164;
        const lobes = 3 + Math.floor(rnd() * 3);
        const baseR = 22 + rnd() * 34;
        for (let l = 0; l < lobes; l++) {
            const ox = cx + (rnd() - 0.5) * baseR * 1.9;
            const oy = cy + (rnd() - 0.5) * baseR * 0.42;
            const rx = baseR * (0.65 + rnd() * 0.72);
            const ry = rx * (0.34 + rnd() * 0.18);
            const alpha = (0.14 + rnd() * 0.22) * (1.0 - Math.max(0, (oy - 145) / 85) * 0.45);
            // Draw wrapped horizontally so u=0 and u=1 join seamlessly with zero sky seam!
            [-512, 0, 512].forEach(shift => {
                const wx = ox + shift;
                if (wx + rx < 0 || wx - rx > 512) return;
                ctx.save();
                ctx.translate(wx, oy);
                ctx.scale(1, ry / rx);
                const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
                g.addColorStop(0.0, `rgba(255,255,255,${alpha.toFixed(3)})`);
                g.addColorStop(0.48, `rgba(246,249,255,${(alpha * 0.58).toFixed(3)})`);
                g.addColorStop(1.0, 'rgba(240,245,255,0.0)');
                ctx.fillStyle = g;
                ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            });
        }
    }

    // Smooth vertical horizon fade mask -> clouds dissolve organically into the horizon!
    ctx.globalCompositeOperation = 'destination-in';
    const mask = ctx.createLinearGradient(0, 0, 0, 256);
    mask.addColorStop(0.0, 'rgba(255,255,255,0.72)');
    mask.addColorStop(0.14, 'rgba(255,255,255,1.0)');
    mask.addColorStop(0.60, 'rgba(255,255,255,1.0)');
    mask.addColorStop(0.86, 'rgba(255,255,255,0.18)');
    mask.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, 512, 256);
    ctx.globalCompositeOperation = 'source-over';

    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
}

function buildSkyAndClouds() {
    skyDomeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(520, 28, 18),
        new THREE.MeshBasicMaterial({ map: _makeSkyTex(TIME_MODES[0].stops, TIME_MODES[0].envGround), side: THREE.BackSide, fog: false })
    );
    scene.add(skyDomeMesh);

    // Visible Sun/Moon Disc + Atmospheric Halo
    sunDiscMesh = new THREE.Mesh(
        new THREE.SphereGeometry(14, 16, 12),
        new THREE.MeshBasicMaterial({ color: TIME_MODES[0].sunDiscCol, fog: false, transparent: true, opacity: 0.92 })
    );
    scene.add(sunDiscMesh);

    sunHaloMesh = new THREE.Sprite(
        new THREE.SpriteMaterial({
            map: _makeSunHaloTex(),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            fog: false
        })
    );
    sunHaloMesh.scale.set(130, 130, 1);
    scene.add(sunHaloMesh);

    // Starfield for Night Mode
    const starCount = 1100;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.44;
        const r = 420;
        starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
        starPos[i * 3 + 1] = Math.cos(phi) * r + 18;
        starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    skyStarPoints = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.9, sizeAttenuation: true, fog: false })
    );
    skyStarPoints.visible = false;
    scene.add(skyStarPoints);

    // Lightweight 2-layer soft transparent cloud domes (2 draw calls total, zero hard oval spheres!)
    clouds = [];
    cloudMatRef = null;
    cloudDomeHigh = new THREE.Mesh(
        new THREE.SphereGeometry(475, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.49),
        new THREE.MeshBasicMaterial({
            map: _makeSoftCloudTex(0, 1.0),
            color: 0xf7f9fc,
            transparent: true,
            opacity: 0.58,
            side: THREE.BackSide,
            depthWrite: false,
            fog: false
        })
    );
    cloudDomeHigh.renderOrder = -2;
    scene.add(cloudDomeHigh);

    cloudDomeLow = new THREE.Mesh(
        new THREE.SphereGeometry(445, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.48),
        new THREE.MeshBasicMaterial({
            map: _makeSoftCloudTex(17, 0.85),
            color: 0xebeef4,
            transparent: true,
            opacity: 0.44,
            side: THREE.BackSide,
            depthWrite: false,
            fog: false
        })
    );
    cloudDomeLow.renderOrder = -1;
    scene.add(cloudDomeLow);
}

const WEATHER_MODES = [
    { label: 'Güneşli', icon: '🌤️', fogMult: 1.0, skyTint: null, roadRough: null },
    { label: 'Yağmurlu', icon: '🌧️', fogMult: 1.48, skyTint: 0x627385, roadRough: 0.36 },
    { label: 'Karlı', icon: '❄️', fogMult: 1.55, skyTint: 0x9fb3c6, roadRough: 0.78 }
];
const TOP_TIME_SVGS = [
    '<svg class="top-svg text-amber-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
    '<svg class="top-svg text-orange-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v3M4.93 7.93l1.41 1.41M19.07 7.93l-1.41 1.41"/><path d="M7 16a5 5 0 0 1 10 0"/><line x1="2" y1="16" x2="22" y2="16"/><line x1="6" y1="20" x2="18" y2="20"/></svg>',
    '<svg class="top-svg text-indigo-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>'
];
const TOP_WEATHER_SVGS = [
    '<svg class="top-svg text-amber-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2M4.93 4.93l1.41 1.41M20 12h2M17.66 6.34l1.41-1.41"/><path d="M16 12a4 4 0 0 0-7.4-2.1"/><path d="M7 19h10a4 4 0 0 0 .5-7.97A5 5 0 0 0 7.6 10.5 3.5 3.5 0 0 0 7 19z"/></svg>',
    '<svg class="top-svg text-sky-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15a4 4 0 0 0 .5-7.97A5 5 0 0 0 8.6 6.5 3.5 3.5 0 0 0 8 15h10z"/><line x1="8" y1="18" x2="7" y2="21"/><line x1="12.5" y1="18" x2="11.5" y2="21"/><line x1="17" y1="18" x2="16" y2="21"/></svg>',
    '<svg class="top-svg text-cyan-200" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="2" x2="12" y2="22"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/><line x1="19.07" y1="4.93" x2="4.93" y2="19.07"/></svg>'
];
let _rainData = null, _snowData = null;
let _activeRainCount = 2600, _activeSnowCount = 2400;

function setWeatherParticleQuality(level) {
    const ratio = level === 'low' ? 0.45 : (level === 'medium' ? 0.65 : (level === 'high' ? 0.85 : 1.0));
    if (_rainData && rainSystem && rainSystem.geometry) {
        _activeRainCount = Math.max(120, Math.round(_rainData.length * ratio));
        rainSystem.geometry.setDrawRange(0, _activeRainCount * 2);
    }
    if (_snowData && snowSystem && snowSystem.geometry) {
        _activeSnowCount = Math.max(120, Math.round(_snowData.length * ratio));
        snowSystem.geometry.setDrawRange(0, _activeSnowCount);
    }
}

function buildWeatherSystems() {
    // 1. Denser Rain Streaks (tight 26m camera-centered cylinder -> ~3x richer rain, still 1 DC!)
    const rainCount = 2600;
    const rPos = new Float32Array(rainCount * 6);
    _rainData = [];
    for (let i = 0; i < rainCount; i++) {
        const rx = (Math.random() - 0.5) * 26;
        const ry = Math.random() * 18;
        const rz = (Math.random() - 0.5) * 26;
        const spd = 25 + Math.random() * 10;
        _rainData.push({ rx, ry, rz, spd, len: 0.72 + Math.random() * 0.52 });
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rainSystem = new THREE.LineSegments(
        rGeo,
        new THREE.LineBasicMaterial({ color: 0xcbe0f4, transparent: true, opacity: 0.44, depthWrite: false })
    );
    rainSystem.frustumCulled = false;
    rainSystem.visible = false;
    scene.add(rainSystem);

    // 2. Richer Drifting Snowflakes (tight 30m camera-centered volume -> ~2.8x denser snowfall, still 1 DC!)
    const snowCount = 2400;
    const sPos = new Float32Array(snowCount * 3);
    _snowData = [];
    for (let i = 0; i < snowCount; i++) {
        _snowData.push({
            rx: (Math.random() - 0.5) * 30,
            ry: Math.random() * 18,
            rz: (Math.random() - 0.5) * 30,
            spd: 2.2 + Math.random() * 2.1,
            phase: Math.random() * Math.PI * 2
        });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    snowSystem = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({
            color: 0xeaf2fa, map: Tex.snowFlake || null, size: 0.16,
            transparent: true, opacity: 0.90, depthWrite: false, sizeAttenuation: true
        })
    );
    snowSystem.frustumCulled = false;
    snowSystem.visible = false;
    scene.add(snowSystem);
}

const _matSwapState = new WeakMap();
function applySnowMaterials(snowAmt) {
    const f = typeof snowAmt === 'boolean' ? (snowAmt ? 1.0 : 0.0) : Math.max(0, Math.min(1, snowAmt || 0));
    const useSnowMaps = f >= 0.35;

    if (typeof winterShaderUniforms !== 'undefined' && winterShaderUniforms.uWinterAmount) {
        winterShaderUniforms.uWinterAmount.value = f;
    }
    if (typeof snowMaterialsRegistry !== 'undefined') {
        for (let i = 0; i < snowMaterialsRegistry.length; i++) {
            const entry = snowMaterialsRegistry[i];
            const m = entry.mat;
            const orig = m && m.userData && m.userData._origSnowState;
            if (!m || !orig) continue;

            // Texture map / vertexColors değişimi yalnızca 0.35 eşiğinden geçerken yapılır (0 shader stall!)
            const prevSwap = !!_matSwapState.get(m);
            if (prevSwap !== useSnowMaps) {
                _matSwapState.set(m, useSnowMaps);
                if (useSnowMaps) {
                    if (entry.snowMap) m.map = entry.snowMap;
                    if (entry.snowBumpMap) m.bumpMap = entry.snowBumpMap;
                    if (entry.snowBumpScale !== null && typeof m.bumpScale === 'number') m.bumpScale = entry.snowBumpScale;
                    if (entry.snowRoughnessMap) m.roughnessMap = entry.snowRoughnessMap;
                    if (entry.snowVertexColors !== null) m.vertexColors = entry.snowVertexColors;
                } else {
                    m.map = orig.map;
                    m.bumpMap = orig.bumpMap;
                    if (orig.bumpScale !== null && typeof m.bumpScale === 'number') m.bumpScale = orig.bumpScale;
                    m.roughnessMap = orig.roughnessMap;
                    m.vertexColors = orig.vertexColors;
                }
                m.needsUpdate = true;
            }

            if (orig.color && m.color && entry.snowColor) {
                const effBlend = (entry.snowMap && useSnowMaps)
                    ? entry.snowBlend * Math.min(1, (f - 0.25) / 0.75)
                    : entry.snowBlend * f;
                m.color.copy(orig.color).lerp(entry.snowColor, Math.max(0, Math.min(1, effBlend)));
            }
            if (entry.snowRoughness !== null && orig.roughness !== null && typeof m.roughness === 'number') {
                m.roughness = orig.roughness + (entry.snowRoughness - orig.roughness) * f;
            }
            if (entry.snowEnvMapIntensity !== null && orig.envMapIntensity !== null && typeof m.envMapIntensity === 'number') {
                m.envMapIntensity = orig.envMapIntensity + (entry.snowEnvMapIntensity - orig.envMapIntensity) * f;
            }
            if (entry.snowEmissive && orig.emissive && m.emissive) {
                m.emissive.copy(orig.emissive).lerp(entry.snowEmissive, f);
                if (entry.snowEmissiveIntensity !== null && orig.emissiveIntensity !== null) {
                    m.emissiveIntensity = orig.emissiveIntensity + (entry.snowEmissiveIntensity - orig.emissiveIntensity) * f;
                }
            }
        }
    }

    // Dağ yamaçlarını yeşilden karlıya pürüzsüz harmanla
    if (typeof mountainMeshRef !== 'undefined' && mountainMeshRef && mountainMeshRef.userData) {
        const ud = mountainMeshRef.userData;
        if (ud.snowColorAttr && ud.origColorAttr) {
            if (!ud.blendColorAttr) {
                ud.blendColorAttr = new THREE.BufferAttribute(new Float32Array(ud.origColorAttr.array.length), 3);
                mountainMeshRef.geometry.setAttribute('color', ud.blendColorAttr);
            }
            const oA = ud.origColorAttr.array, sA = ud.snowColorAttr.array, bA = ud.blendColorAttr.array;
            for (let k = 0; k < bA.length; k++) bA[k] = oA[k] + (sA[k] - oA[k]) * f;
            ud.blendColorAttr.needsUpdate = true;
        }
    }

    // Çatı ve tabela kar örtüsü yumuşakça belirir/erir
    if (typeof snowWorldGroup !== 'undefined' && snowWorldGroup && snowWorldGroup.userData && snowWorldGroup.userData.roofCapMat) {
        const op = Math.max(0, Math.min(1, (f - 0.08) / 0.48));
        snowWorldGroup.userData.roofCapMat.opacity = op;
        if (snowWorldGroup.userData.roofCapIM) snowWorldGroup.userData.roofCapIM.visible = op > 0.01;
        if (snowWorldGroup.userData.lipIM) snowWorldGroup.userData.lipIM.visible = op > 0.04;
    }

    // Contact AO gölgelerini kar kalınlığına göre yumuşakça kaldır
    const liftT = Math.min(1, f * 2.5);
    if (typeof snowContactLiftRefs !== 'undefined') {
        for (let i = 0; i < snowContactLiftRefs.length; i++) {
            const ref = snowContactLiftRefs[i];
            if (ref && ref.obj) ref.obj.position.y = ref.dryY + (ref.snowY - ref.dryY) * liftT;
        }
    }
    if (typeof contactShadowMesh !== 'undefined' && contactShadowMesh) {
        contactShadowMesh.position.y = 0.072 + (0.098 - 0.072) * liftT;
        contactShadowMesh.renderOrder = f > 0.15 ? 7 : 0;
    }
    if (typeof updateTruckSnowVisuals === 'function') {
        updateTruckSnowVisuals(
            typeof vehicle !== 'undefined' ? (vehicle.snowAccum || 0) : 0,
            typeof vehicle !== 'undefined' ? (vehicle.dirtLevel || 0) : 0,
            f > 0.15
        );
    }
}

function setWeather(modeIdx) {
    const idx = ((modeIdx % WEATHER_MODES.length) + WEATHER_MODES.length) % WEATHER_MODES.length;
    if (typeof DynamicWeather !== 'undefined') {
        if (idx === 0) {
            DynamicWeather.reset();
            setTimeOfDay(state.timeOfDay);
        } else if (idx === 1) {
            DynamicWeather.setSeason('summer', true);
            DynamicWeather.startPrecipitation(0.95);
        } else {
            DynamicWeather.setSeason('winter', true);
            DynamicWeather.startPrecipitation(0.95);
        }
        return;
    }
    state.weather = idx;
    setTimeOfDay(state.timeOfDay);
}

function cycleWeather() {
    if (typeof DynamicWeather !== 'undefined') {
        DynamicWeather.togglePrecipitation();
        return;
    }
    setWeather((state.weather + 1) % WEATHER_MODES.length);
}

function updateWeather(dt, elapsed) {
    if (!camera) return;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;

    // Active vehicle cab exclusion transform (zero allocations, keeps snow & rain strictly OUTSIDE cabin!)
    const hasVeh = typeof vehicle !== 'undefined' && vehicle;
    const vPos = hasVeh ? (vehicle.renderPos || vehicle.pos) : null;
    const vHead = hasVeh ? ((typeof vehicle.renderHeading === 'number') ? vehicle.renderHeading : vehicle.heading) : 0;
    const vx = vPos ? vPos.x : 99999, vy = vPos ? vPos.y : -999, vz = vPos ? vPos.z : 99999;
    const fwdX = Math.sin(vHead), fwdZ = Math.cos(vHead);
    const leftX = Math.cos(vHead), leftZ = -Math.sin(vHead);

    const rInt = state.rainIntensity || 0;
    const sInt = state.snowIntensity || 0;
    if (rInt > 0.01 && rainSystem && _rainData) {
        const attr = rainSystem.geometry.attributes.position;
        const arr = attr.array;
        const drawR = Math.max(40, Math.round(_activeRainCount * rInt));
        for (let i = 0; i < drawR; i++) {
            const p = _rainData[i];
            p.ry -= p.spd * dt;
            if (p.ry < -3) p.ry = 18;
            const wx = cx + p.rx, wy = cy + p.ry - 3, wz = cz + p.rz;
            const j = i * 6;

            let insideCab = false;
            const dx = wx - vx, dz = wz - vz;
            if (dx > -4.5 && dx < 4.5 && dz > -4.5 && dz < 4.5) {
                const ly = wy - vy;
                if (ly > 0.25 && ly < 3.25) {
                    const lx = dx * leftX + dz * leftZ;
                    if (lx > -1.26 && lx < 1.26) {
                        const lz = dx * fwdX + dz * fwdZ;
                        const wsMaxZ = 3.66 - 0.136 * Math.max(0, ly - 1.56);
                        if (lz > 0.72 && lz < wsMaxZ) insideCab = true;
                    }
                }
            }

            if (insideCab) {
                arr[j] = 0; arr[j + 1] = -99; arr[j + 2] = 0;
                arr[j + 3] = 0; arr[j + 4] = -99; arr[j + 5] = 0;
            } else {
                arr[j]     = wx;
                arr[j + 1] = wy;
                arr[j + 2] = wz;
                arr[j + 3] = wx + 0.10;
                arr[j + 4] = wy + p.len;
                arr[j + 5] = wz + 0.08;
            }
        }
        attr.needsUpdate = true;
    }
    if (sInt > 0.01 && snowSystem && _snowData) {
        const attr = snowSystem.geometry.attributes.position;
        const arr = attr.array;
        const drawS = Math.max(40, Math.round(_activeSnowCount * sInt));
        for (let i = 0; i < drawS; i++) {
            const p = _snowData[i];
            p.ry -= p.spd * dt;
            p.rx += Math.sin(elapsed * 0.9 + p.phase) * 0.72 * dt;
            if (p.ry < -3) p.ry = 18;
            const wx = cx + p.rx, wy = cy + p.ry - 3, wz = cz + p.rz;
            const j = i * 3;

            let insideCab = false;
            const dx = wx - vx, dz = wz - vz;
            if (dx > -4.5 && dx < 4.5 && dz > -4.5 && dz < 4.5) {
                const ly = wy - vy;
                if (ly > 0.40 && ly < 3.22) {
                    const lx = dx * leftX + dz * leftZ;
                    if (lx > -1.26 && lx < 1.26) {
                        const lz = dx * fwdX + dz * fwdZ;
                        const wsMaxZ = 3.66 - 0.136 * Math.max(0, ly - 1.56);
                        if (lz > 0.72 && lz < wsMaxZ) insideCab = true;
                    }
                }
            }

            if (insideCab) {
                arr[j] = 0; arr[j + 1] = -99; arr[j + 2] = 0;
            } else {
                arr[j]     = wx;
                arr[j + 1] = wy;
                arr[j + 2] = wz;
            }
        }
        attr.needsUpdate = true;
    }
}

function syncLightingBrightness() {
    const m = TIME_MODES[state.timeOfDay] || TIME_MODES[0];
    const noEnv = !scene || !scene.environment; // Düşük modda PMREM kapalıysa ortam + güneş ışığını telafi et
    const isSnow = (state.weather === 2);
    const isRain = (state.weather === 1);

    if (renderer) {
        renderer.toneMappingExposure = isRain
            ? m.exposure * 0.96
            : (isSnow && state.timeOfDay === 0 ? 1.04 : (state.timeOfDay === 0 ? 1.06 : m.exposure));
    }

    if (sunLight) {
        const sunBoost = noEnv ? (state.timeOfDay === 2 ? 1.15 : 1.24) : 1.0;
        if (isSnow && state.timeOfDay === 0) {
            sunLight.color.setHex(0xfff1dc);
            sunLight.intensity = m.sunInt * 1.10 * sunBoost;
        } else {
            sunLight.color.setHex(m.sunColor);
            sunLight.intensity = m.sunInt * sunBoost;
        }
    }

    if (hemiLightRef) {
        const envFill = noEnv ? (state.timeOfDay === 2 ? 0.24 : 0.46) : 0.0;
        if (isSnow && state.timeOfDay !== 2) {
            hemiLightRef.color.setHex(0x7ba8db);
            hemiLightRef.groundColor.setHex(0x465970);
            hemiLightRef.intensity = (state.timeOfDay === 0 ? 0.54 : 0.52) + envFill;
        } else {
            hemiLightRef.color.setHex(m.hemiSky);
            hemiLightRef.groundColor.setHex(m.hemiGround);
            hemiLightRef.intensity = m.hemiInt + envFill;
        }
    }
}

function syncHeadlightIntensity() {
    if (typeof headlightSpots === 'undefined' || !headlightSpots) return;
    const sC = Math.max(0, Math.min(1, state.snowCover || 0));
    const tod = state.timeOfDay || 0;
    let targetInt = 0.0;
    if (state.lightsOn) {
        const dryI = (tod === 0) ? 1.35 : 2.10;
        const snowI = (tod === 2) ? 0.72 : (tod === 1 ? 0.56 : 0.36);
        targetInt = dryI + (snowI - dryI) * sC;
    }
    const pen = 0.55 + (0.78 - 0.55) * sC;
    headlightSpots.forEach(s => {
        s.intensity = targetInt;
        s.penumbra = pen;
    });
    if (typeof syncBlenderHeadlightGlow === 'function') syncBlenderHeadlightGlow();
}

function setTimeOfDay(modeIdx) {
    state.timeOfDay = modeIdx % TIME_MODES.length;
    const m = TIME_MODES[state.timeOfDay];
    const wm = WEATHER_MODES[state.weather || 0] || WEATHER_MODES[0];

    const bgCol = new THREE.Color(m.bg);
    const fogCol = new THREE.Color(m.fog);
    if (wm.skyTint && state.timeOfDay !== 2) {
        bgCol.lerp(new THREE.Color(wm.skyTint), state.weather === 2 ? 0.38 : 0.42);
        fogCol.lerp(new THREE.Color(wm.skyTint), state.weather === 2 ? 0.42 : 0.44);
    }
    scene.background.copy(bgCol);
    scene.fog.color.copy(fogCol);
    scene.fog.density = m.fogDens * wm.fogMult;

    if (skyDomeMesh) {
        if (skyDomeMesh.material.map) skyDomeMesh.material.map.dispose();
        skyDomeMesh.material.map = _makeSkyTex(m.stops, m.envGround);
        skyDomeMesh.material.needsUpdate = true;
    }

    if (sunDiscMesh && sunHaloMesh) {
        const dir = new THREE.Vector3(m.sunPos[0], m.sunPos[1], m.sunPos[2]).normalize();
        const dist = 410;
        sunDiscMesh.position.copy(dir).multiplyScalar(dist);
        sunDiscMesh.material.color.setHex(m.sunDiscCol);
        sunDiscMesh.material.opacity = m.sunDiscOpacity;
        sunHaloMesh.position.copy(dir).multiplyScalar(dist - 10);
        sunHaloMesh.material.color.setHex(m.sunDiscCol);
        sunHaloMesh.material.opacity = state.timeOfDay === 2 ? 0.35 : (state.timeOfDay === 1 ? 0.88 : 0.65);
    }

    if (skyStarPoints) skyStarPoints.visible = m.stars;
    if (cloudMatRef) cloudMatRef.color.setHex(m.cloudCol);

    // Sync soft 2-layer sky clouds across Day / Dusk / Night & Sunny / Rain / Snow
    const w = state.weather || 0;
    if (cloudDomeHigh && cloudDomeHigh.material) {
        if (state.timeOfDay === 2) {
            cloudDomeHigh.material.color.setHex(0x18273e);
            cloudDomeHigh.material.opacity = w === 0 ? 0.14 : 0.24;
        } else if (state.timeOfDay === 1) {
            cloudDomeHigh.material.color.setHex(w === 1 ? 0x8e726e : (w === 2 ? 0xc8b2ab : 0xffbe94));
            cloudDomeHigh.material.opacity = w === 0 ? 0.64 : 0.74;
        } else {
            cloudDomeHigh.material.color.setHex(w === 1 ? 0x7b8b9c : (w === 2 ? 0xd2dde8 : 0xf7f9fc));
            cloudDomeHigh.material.opacity = w === 1 ? 0.78 : (w === 2 ? 0.76 : 0.58);
        }
    }
    if (cloudDomeLow && cloudDomeLow.material) {
        if (state.timeOfDay === 2) {
            cloudDomeLow.material.color.setHex(0x132034);
            cloudDomeLow.material.opacity = w === 0 ? 0.09 : 0.18;
        } else if (state.timeOfDay === 1) {
            cloudDomeLow.material.color.setHex(w === 1 ? 0x6f595a : (w === 2 ? 0xa99694 : 0xe88966));
            cloudDomeLow.material.opacity = w === 0 ? 0.50 : 0.62;
        } else {
            cloudDomeLow.material.color.setHex(w === 1 ? 0x637384 : (w === 2 ? 0xbac8d6 : 0xebeef4));
            cloudDomeLow.material.opacity = w === 1 ? 0.68 : (w === 2 ? 0.64 : 0.44);
        }
    }

    if (bloomPass) {
        if (state.weather === 2) {
            bloomPass.threshold = state.timeOfDay === 0 ? 0.98 : (state.timeOfDay === 1 ? 0.93 : 0.94);
            bloomPass.strength = state.timeOfDay === 0 ? 0.08 : (state.timeOfDay === 1 ? 0.14 : 0.16);
            bloomPass.radius = 0.36;
        } else {
            bloomPass.threshold = m.bloomThreshold;
            bloomPass.strength = m.bloomStrength;
            bloomPass.radius = m.bloomRadius;
        }
    }

    // Bake fresh sky reflection map into scene.environment!
    updateEnvironmentMap(m, state.weather === 2);
    syncLightingBrightness();
    syncHeadlightIntensity();

    // Toggle street lamps & glowing windows (respecting per-material nightScale!)
    nightWindowMats.forEach(mat => {
        const scale = (mat.userData && mat.userData.nightScale !== undefined) ? mat.userData.nightScale : 0.78;
        mat.emissiveIntensity = m.winGlow * scale;
    });
    streetLampBulbMats.forEach(mat => {
        mat.color.setHex(m.lampsOn ? 0xfff3c4 : 0x64748b);
    });
    streetLampLights.forEach(pl => { pl.intensity = m.lampsOn ? (state.timeOfDay === 2 ? 2.1 : 0.90) : 0; });
    if (typeof updateNearestLampLights === 'function') updateNearestLampLights();

    // Weather-aware asphalt contrast (darker slushy charcoal-grey in Snow vs. wet sheen in Rain vs. saved original in Dry!)
    const asphaltMats = [
        typeof roadMatRef !== 'undefined' ? roadMatRef : null,
        typeof interMatRef !== 'undefined' ? interMatRef : null,
        typeof lfRoadMatRef !== 'undefined' ? lfRoadMatRef : null
    ];
    asphaltMats.forEach(rm => {
        if (!rm) return;
        if (!rm.userData) rm.userData = {};
        if (!rm.userData._origRoadState) {
            rm.userData._origRoadState = {
                color: rm.color ? rm.color.clone() : new THREE.Color(0xffffff),
                roughness: typeof rm.roughness === 'number' ? rm.roughness : 1.0,
                envMapIntensity: typeof rm.envMapIntensity === 'number' ? rm.envMapIntensity : 1.0
            };
        }
        const origR = rm.userData._origRoadState;
        if (state.weather === 2) {
            // Slushy darker charcoal-grey asphalt for unmistakable contrast against bright snow-covered surroundings
            rm.color.copy(origR.color).multiplyScalar(0.68);
            rm.roughness = 0.64;
            rm.envMapIntensity = state.timeOfDay === 2 ? 1.45 : 1.15;
        } else if (state.weather === 1) {
            rm.color.copy(origR.color).multiplyScalar(0.84);
            rm.roughness = 0.36;
            rm.envMapIntensity = 1.85;
        } else {
            rm.color.copy(origR.color);
            rm.roughness = state.timeOfDay === 2 ? Math.min(origR.roughness, 0.62) : (state.timeOfDay === 1 ? Math.min(origR.roughness, 0.85) : origR.roughness);
            rm.envMapIntensity = state.timeOfDay === 2 ? 1.55 : origR.envMapIntensity;
        }
        rm.needsUpdate = true;
    });

    // Sync cockpit interior material mood across Gündüz / Akşamüstü / Gece (supports matcap & standard!)
    if (typeof cockpitInteriorMats !== 'undefined' && cockpitInteriorMats.length > 0) {
        cockpitInteriorMats.forEach(entry => {
            if (entry.isMatcap) {
                const hex = state.timeOfDay === 1 ? entry.duskTint : (state.timeOfDay === 2 ? entry.nightTint : entry.dayTint);
                entry.mat.color.setHex(hex);
            } else if (state.timeOfDay === 1) {
                entry.mat.emissive.setHex(entry.duskCol);
                entry.mat.emissiveIntensity = entry.dusk;
            } else if (state.timeOfDay === 2) {
                entry.mat.emissive.setHex(entry.dayCol);
                entry.mat.emissiveIntensity = entry.night;
            } else {
                entry.mat.emissive.setHex(entry.dayCol);
                entry.mat.emissiveIntensity = entry.day;
            }
        });
    }

    // Update HUD time button
    const btn = document.getElementById('btn-time');
    if (btn) {
        btn.innerHTML = TOP_TIME_SVGS[state.timeOfDay] || TOP_TIME_SVGS[0];
        btn.title = `Zaman: ${m.label} (T)`;
    }
    if (typeof SnowField !== 'undefined' && SnowField.ready) {
        SnowField.syncLighting(state.timeOfDay);
    }
}

function cycleTimeOfDay() {
    const next = (state.timeOfDay + 1) % TIME_MODES.length;
    state.dayCyclePhase = next === 0 ? 0.22 : (next === 1 ? 0.50 : 0.80);
    setTimeOfDay(next);
}

const _dynSunPos = [72, 46, -52];
const _dynColA = new THREE.Color();
const _dynColB = new THREE.Color();
const _dynColOut = new THREE.Color();
let _dynEnvTimer = 0;

function getActiveSunPos() {
    if (state.dynamicTimeEnabled) return _dynSunPos;
    const tod = TIME_MODES[state.timeOfDay] || TIME_MODES[0];
    return tod.sunPos;
}

// 12 dakikalik (720 sn) akici gun-gece dongusu (0 GPU stalli: PMREM & gokyuzu 8 sn'de bir yenilenir)
function updateDynamicTime(dt) {
    if (!state.dynamicTimeEnabled || !scene || !sunLight) return;

    state.dayCyclePhase = ((state.dayCyclePhase || 0) + dt / 720.0) % 1.0;
    const ph = state.dayCyclePhase; // 0.00=Sabah, 0.25=Oglen, 0.50=Aksamustu, 0.75=Gece yarisi

    // Gunes/Ay yorungesi (dogudan dogar, batidan batar)
    const ang = (ph - 0.02) * Math.PI * 2;
    const sunElev = Math.sin(ang);
    const isNight = sunElev < -0.06;
    const elevPos = isNight ? Math.max(0.28, -sunElev) : Math.max(0.14, sunElev);
    _dynSunPos[0] = Math.cos(ang) * 98;
    _dynSunPos[1] = 16 + elevPos * 64;
    _dynSunPos[2] = -46;

    // 4 keyframe arasinda yumusak gecis: 0=Gunduz, 1=Aksamustu, 2=Gece
    let fromIdx = 0, toIdx = 0, t = 0;
    if (ph < 0.36) {
        fromIdx = 0; toIdx = 0; t = 0;
    } else if (ph < 0.52) {
        fromIdx = 0; toIdx = 1; t = (ph - 0.36) / 0.16;
    } else if (ph < 0.64) {
        fromIdx = 1; toIdx = 2; t = (ph - 0.52) / 0.12;
    } else if (ph < 0.88) {
        fromIdx = 2; toIdx = 2; t = 0;
    } else {
        fromIdx = 2; toIdx = 0; t = (ph - 0.88) / 0.12;
    }
    const smoothT = t * t * (3 - 2 * t);
    const mA = TIME_MODES[fromIdx], mB = TIME_MODES[toIdx];
    const wm = WEATHER_MODES[state.weather || 0] || WEATHER_MODES[0];

    // Kesikli timeOfDay durumu (kokpit/ikon/bloom uyumu icin)
    const bucket = (ph >= 0.60 && ph < 0.92) ? 2 : ((ph >= 0.42 && ph < 0.60) || ph >= 0.92 ? 1 : 0);
    const bucketChanged = bucket !== state.timeOfDay;
    if (bucketChanged) state.timeOfDay = bucket;

    // Ucuz her kare renk ve isik harmani (dinamik bulut & yağış ile kesintisiz uyumlu)
    const dynOvercast = Math.max((state.cloudCover || 0) * 0.65, state.rainIntensity || 0, state.snowIntensity || 0);
    const tintHex = state.season === 'winter' ? 0x9fb3c6 : 0x627385;
    _dynColA.setHex(mA.bg); _dynColB.setHex(mB.bg);
    _dynColOut.copy(_dynColA).lerp(_dynColB, smoothT);
    if (dynOvercast > 0.01 && bucket !== 2) _dynColOut.lerp(_dynColA.setHex(tintHex), dynOvercast * 0.40);
    scene.background.copy(_dynColOut);

    _dynColA.setHex(mA.fog); _dynColB.setHex(mB.fog);
    _dynColOut.copy(_dynColA).lerp(_dynColB, smoothT);
    if (dynOvercast > 0.01 && bucket !== 2) _dynColOut.lerp(_dynColA.setHex(tintHex), dynOvercast * 0.42);
    scene.fog.color.copy(_dynColOut);
    scene.fog.density = (mA.fogDens + (mB.fogDens - mA.fogDens) * smoothT) * (1.0 + dynOvercast * 0.52);

    _dynColA.setHex(mA.sunColor); _dynColB.setHex(mB.sunColor);
    sunLight.color.copy(_dynColA).lerp(_dynColB, smoothT);
    sunLight.intensity = mA.sunInt + (mB.sunInt - mA.sunInt) * smoothT;

    if (hemiLightRef) {
        _dynColA.setHex(mA.hemiSky); _dynColB.setHex(mB.hemiSky);
        hemiLightRef.color.copy(_dynColA).lerp(_dynColB, smoothT);
        _dynColA.setHex(mA.hemiGround); _dynColB.setHex(mB.hemiGround);
        hemiLightRef.groundColor.copy(_dynColA).lerp(_dynColB, smoothT);
        hemiLightRef.intensity = mA.hemiInt + (mB.hemiInt - mA.hemiInt) * smoothT;
    }

    const winGlow = mA.winGlow + (mB.winGlow - mA.winGlow) * smoothT;
    for (let i = 0; i < nightWindowMats.length; i++) {
        const mat = nightWindowMats[i];
        const scale = (mat.userData && mat.userData.nightScale !== undefined) ? mat.userData.nightScale : 0.78;
        mat.emissiveIntensity = winGlow * scale;
    }
    if (skyStarPoints) skyStarPoints.visible = (bucket === 2);

    // Pahali gokyuzu gradyani + PMREM + sokak lambasi durumu yalnizca faz degisince / 8 sn'de bir yenilenir
    _dynEnvTimer += dt;
    if (bucketChanged || _dynEnvTimer >= 8.0) {
        _dynEnvTimer = 0;
        const mCur = TIME_MODES[state.timeOfDay];
        streetLampBulbMats.forEach(mat => mat.color.setHex(mCur.lampsOn ? 0xfff3c4 : 0x64748b));
        if (typeof updateNearestLampLights === 'function') updateNearestLampLights();
        if (typeof syncHeadlightIntensity === 'function') syncHeadlightIntensity();
        if (typeof SnowField !== 'undefined' && SnowField.ready) SnowField.syncLighting(state.timeOfDay);
        const btn = document.getElementById('btn-time');
        if (btn) {
            btn.innerHTML = TOP_TIME_SVGS[state.timeOfDay] || TOP_TIME_SVGS[0];
            btn.title = `Dinamik Zaman: ${mCur.label} (T)`;
        }
        if (bucketChanged && skyDomeMesh) {
            if (skyDomeMesh.material.map) skyDomeMesh.material.map.dispose();
            skyDomeMesh.material.map = _makeSkyTex(mCur.stops, mCur.envGround);
            skyDomeMesh.material.needsUpdate = true;
            updateEnvironmentMap(mCur, state.weather === 2);
        }
    }
}

// ============================================================
// 4B. SÜREKLİ ATMOSFER & DİNAMİK MEVSİM/HAVA MOTORU (YAZ / KIŞ)
//     - Yaz: Açık -> Bulutlanma -> Çiseleme -> Yağmur -> Açılma -> Kuruma
//     - Kış: Soğuk Açık (karsız) -> Bulutlanma -> Kar (~52sn birikme) ->
//            Kar Durur (kar kalır, ~3.5dk çok yavaş erir; erimeden tekrar
//            başlarsa kaldığı yerden üstüne birikir)
//     - Kış -> Yaz: Yerdeki kar ~9 sn'de hızla eriyip ıslak yoldan kuruyarak yaza geçer
// ============================================================
const _atmBg = new THREE.Color(), _atmFog = new THREE.Color(), _atmTint = new THREE.Color();
const _atmC1 = new THREE.Color(), _atmC2 = new THREE.Color();

function syncContinuousAtmosphere() {
    if (!scene) return;
    const m = TIME_MODES[state.timeOfDay] || TIME_MODES[0];
    const cc = state.cloudCover || 0;
    const rI = state.rainIntensity || 0;
    const sI = state.snowIntensity || 0;
    const sC = state.snowCover || 0;
    const wet = state.groundWetness || 0;
    const tod = state.timeOfDay || 0;
    const isWin = state.season === 'winter';

    // 1. Parçacık yoğunluğu & şeffaflığı (yağış şiddetine göre kademeli başlar/durur)
    if (rainSystem && _rainData) {
        rainSystem.visible = rI > 0.01;
        if (rainSystem.visible) {
            const cnt = Math.max(40, Math.round(_activeRainCount * rI));
            rainSystem.geometry.setDrawRange(0, cnt * 2);
            rainSystem.material.opacity = 0.14 + rI * 0.32;
        }
    }
    if (snowSystem && _snowData) {
        snowSystem.visible = sI > 0.01;
        if (snowSystem.visible) {
            const cnt = Math.max(40, Math.round(_activeSnowCount * sI));
            snowSystem.geometry.setDrawRange(0, cnt);
            snowSystem.material.opacity = 0.24 + sI * 0.68;
        }
    }

    // 2. Gökyüzü, sis ve güneş diski bulut geçişi (Dinamik zaman kapalıyken)
    const overcast = Math.max(cc * 0.65, rI, sI);
    if (!state.dynamicTimeEnabled) {
        _atmBg.setHex(m.bg);
        _atmFog.setHex(m.fog);
        if (tod !== 2 && overcast > 0.01) {
            _atmTint.setHex(isWin ? 0x9fb3c6 : 0x627385);
            _atmBg.lerp(_atmTint, overcast * 0.42);
            _atmFog.lerp(_atmTint, overcast * 0.44);
        }
        scene.background.copy(_atmBg);
        scene.fog.color.copy(_atmFog);
        scene.fog.density = m.fogDens * (1.0 + overcast * 0.52);
    }
    if (sunDiscMesh && sunHaloMesh) {
        const sunVis = Math.max(0.08, 1.0 - cc * 0.82);
        sunDiscMesh.material.opacity = m.sunDiscOpacity * sunVis;
        sunHaloMesh.material.opacity = (tod === 2 ? 0.35 : (tod === 1 ? 0.88 : 0.65)) * sunVis;
    }

    // 3. İki katmanlı bulut kubbesi (açıktan kapalı fırtınaya pürüzsüz yoğunlaşma)
    if (cloudDomeHigh && cloudDomeHigh.material) {
        if (tod === 2) {
            cloudDomeHigh.material.color.setHex(0x18273e);
            cloudDomeHigh.material.opacity = 0.10 + cc * 0.18;
        } else if (tod === 1) {
            _atmC1.setHex(0xffbe94); _atmC2.setHex(isWin ? 0xc8b2ab : 0x8e726e);
            cloudDomeHigh.material.color.copy(_atmC1).lerp(_atmC2, cc);
            cloudDomeHigh.material.opacity = 0.28 + cc * 0.50;
        } else {
            _atmC1.setHex(0xf7f9fc); _atmC2.setHex(isWin ? 0xd2dde8 : 0x7b8b9c);
            cloudDomeHigh.material.color.copy(_atmC1).lerp(_atmC2, cc);
            cloudDomeHigh.material.opacity = 0.22 + cc * 0.60;
        }
    }
    if (cloudDomeLow && cloudDomeLow.material) {
        if (tod === 2) {
            cloudDomeLow.material.color.setHex(0x132034);
            cloudDomeLow.material.opacity = 0.06 + cc * 0.15;
        } else if (tod === 1) {
            _atmC1.setHex(0xe88966); _atmC2.setHex(isWin ? 0xa99694 : 0x6f595a);
            cloudDomeLow.material.color.copy(_atmC1).lerp(_atmC2, cc);
            cloudDomeLow.material.opacity = 0.16 + cc * 0.50;
        } else {
            _atmC1.setHex(0xebeef4); _atmC2.setHex(isWin ? 0xbac8d6 : 0x637384);
            cloudDomeLow.material.color.copy(_atmC1).lerp(_atmC2, cc);
            cloudDomeLow.material.opacity = 0.12 + cc * 0.58;
        }
    }

    // 4. Asfalt ıslaklık & kar-çamur kontrastı (yağmurda ve eriyen karda gerçekçi parlak ıslak asfalt!)
    const asphaltMats = [roadMatRef, interMatRef, lfRoadMatRef];
    for (let i = 0; i < asphaltMats.length; i++) {
        const rm = asphaltMats[i];
        if (!rm || !rm.userData || !rm.userData._origRoadState) continue;
        const origR = rm.userData._origRoadState;
        const darken = 1.0 - Math.max(wet * 0.20, sC * 0.30);
        rm.color.copy(origR.color).multiplyScalar(darken);
        const dryRough = tod === 2 ? Math.min(origR.roughness, 0.62) : (tod === 1 ? Math.min(origR.roughness, 0.85) : origR.roughness);
        rm.roughness = dryRough + (0.34 - dryRough) * wet;
        const baseEnv = tod === 2 ? 1.55 : origR.envMapIntensity;
        rm.envMapIntensity = baseEnv + (1.85 - baseEnv) * wet;
    }

    // 5. Güneş ve ortam ışığını bulutlanmaya & kar örtüsüne göre yumuşat
    if (!state.dynamicTimeEnabled && sunLight) {
        const noEnv = !scene.environment;
        const sunBoost = noEnv ? (tod === 2 ? 1.15 : 1.24) : 1.0;
        const cloudDim = 1.0 - cc * (isWin ? 0.14 : 0.24);
        const snowLift = (sC > 0.2 && tod === 0) ? (1.0 + sC * 0.08) : 1.0;
        sunLight.intensity = m.sunInt * sunBoost * cloudDim * snowLift;
    }
    if (!state.dynamicTimeEnabled && hemiLightRef && tod !== 2) {
        const noEnv = !scene.environment;
        const envFill = noEnv ? 0.46 : 0.0;
        _atmC1.setHex(m.hemiSky); _atmC2.setHex(0x7ba8db);
        hemiLightRef.color.copy(_atmC1).lerp(_atmC2, sC);
        _atmC1.setHex(m.hemiGround); _atmC2.setHex(0x465970);
        hemiLightRef.groundColor.copy(_atmC1).lerp(_atmC2, sC);
        hemiLightRef.intensity = m.hemiInt + envFill;
    }
}

const DynamicWeather = (function () {
    const FULL_ACCUM_SEC = 52.0;        // 0 -> tam kar kalınlığı (~52 sn)
    const SLOW_MELT_SEC  = 210.0;       // kar durduktan sonra tam erime (~3.5 dk)
    const SEASON_MELT_SEC = 9.0;        // Kış -> Yaz hızlı erime (~9 sn)

    let phase = 'clear';                // 'clear' | 'gathering' | 'light' | 'precip' | 'clearing'
    let phaseTimer = 50.0;
    let targetRain = 0.0;
    let targetSnow = 0.0;
    let targetCloud = 0.14;
    let _uiKey = '';
    let _lastMatSnow = -1;
    let _lastEnvSnow = -1;
    let _streamFrozen = false;
    let _litterHidden = false;
    let _audioTimer = 0;
    let _headlightTimer = 0;
    let _sweepBlockedToast = false;

    const randRange = (a, b) => a + Math.random() * (b - a);
    const clamp01 = v => v < 0 ? 0 : (v > 1 ? 1 : v);
    const moveToward = (cur, tgt, rate, dt) => {
        const d = tgt - cur;
        const step = rate * dt;
        return Math.abs(d) <= step ? tgt : cur + Math.sign(d) * step;
    };

    // index.html düzenlenmese bile #btn-season ve #set-season-btn butonlarını otomatik oluşturur ve bağlar
    function _ensureSeasonButtons() {
        let sBtn = document.getElementById('btn-season');
        if (!sBtn) {
            const wBtn = document.getElementById('btn-weather');
            if (wBtn && wBtn.parentNode) {
                sBtn = document.createElement('button');
                sBtn.id = 'btn-season';
                sBtn.type = 'button';
                sBtn.className = (wBtn.className || 'top-icon-btn').replace(/icon-only/g, '') + ' px-2.5 w-auto gap-1';
                sBtn.style.width = 'auto';
                sBtn.style.paddingLeft = '9px';
                sBtn.style.paddingRight = '9px';
                wBtn.parentNode.insertBefore(sBtn, wBtn);
            }
        }
        if (sBtn && !sBtn.dataset.dwBound) {
            sBtn.dataset.dwBound = '1';
            sBtn.addEventListener('click', () => {
                if (typeof audio !== 'undefined' && audio.unlock) audio.unlock();
                toggleSeason();
            });
        }

        let setSBtn = document.getElementById('set-season-btn');
        if (!setSBtn) {
            const setWBtn = document.getElementById('set-weather-btn');
            if (setWBtn && setWBtn.parentNode) {
                setSBtn = document.createElement('button');
                setSBtn.id = 'set-season-btn';
                setSBtn.type = 'button';
                setSBtn.className = setWBtn.className;
                setWBtn.parentNode.insertBefore(setSBtn, setWBtn);
            }
        }
        if (setSBtn && !setSBtn.dataset.dwBound) {
            setSBtn.dataset.dwBound = '1';
            setSBtn.addEventListener('click', () => {
                if (typeof audio !== 'undefined' && audio.unlock) audio.unlock();
                toggleSeason();
            });
        }
    }

    function _enterPhase(next, durOverride) {
        phase = next;
        const isWin = state.season === 'winter';
        if (next === 'clear') {
            phaseTimer = durOverride || (isWin ? randRange(42, 72) : randRange(48, 82));
            targetCloud = isWin ? 0.18 : 0.14;
            targetRain = 0.0;
            targetSnow = 0.0;
        } else if (next === 'gathering') {
            phaseTimer = durOverride || randRange(10, 16);
            targetCloud = 0.86;
            targetRain = 0.0;
            targetSnow = 0.0;
        } else if (next === 'light') {
            phaseTimer = durOverride || randRange(8, 13);
            targetCloud = 0.92;
            targetRain = isWin ? 0.0 : 0.34;
            targetSnow = isWin ? 0.36 : 0.0;
        } else if (next === 'precip') {
            phaseTimer = durOverride || (isWin ? randRange(46, 68) : randRange(36, 56));
            targetCloud = 0.98;
            targetRain = isWin ? 0.0 : randRange(0.84, 1.0);
            targetSnow = isWin ? randRange(0.85, 1.0) : 0.0;
        } else if (next === 'clearing') {
            phaseTimer = durOverride || randRange(10, 15);
            targetCloud = isWin ? 0.22 : 0.16;
            targetRain = 0.0;
            targetSnow = 0.0;
        }
    }

    function startPrecipitation(strength) {
        const isWin = state.season === 'winter';
        state.seasonMeltingToSummer = false;
        targetCloud = 0.96;
        if (state.cloudCover < 0.48) state.cloudCover = 0.48;
        _enterPhase('precip', isWin ? randRange(50, 75) : randRange(40, 62));
        if (typeof strength === 'number') {
            if (isWin) targetSnow = clamp01(strength);
            else targetRain = clamp01(strength);
        }
        syncUI(true);
    }

    function setSeason(seasonKey, silent) {
        const next = seasonKey === 'winter' ? 'winter' : 'summer';
        if (state.season === next && !silent) return;
        state.season = next;

        if (next === 'summer') {
            targetSnow = 0.0;
            if ((state.snowCover || 0) > 0.01) {
                state.seasonMeltingToSummer = true;
                _enterPhase('clear', randRange(45, 75));
                if (!silent && typeof showRadioToast === 'function') {
                    showRadioToast('☀️ Yaz mevsimi seçildi — yerdeki karlar eriyor...');
                }
            } else {
                state.seasonMeltingToSummer = false;
                _enterPhase('clear', randRange(45, 75));
                if (!silent && typeof showRadioToast === 'function') {
                    showRadioToast('☀️ Yaz mevsimine geçildi.');
                }
            }
        } else {
            state.seasonMeltingToSummer = false;
            targetRain = 0.0;
            _enterPhase('clear', randRange(22, 38));
            if (!silent && typeof showRadioToast === 'function') {
                showRadioToast('❄️ Kış mevsimi seçildi. Kar birazdan başlayacak veya M ile başlatabilirsiniz.');
            }
        }
        syncUI(true);
    }

    function toggleSeason() {
        setSeason(state.season === 'winter' ? 'summer' : 'winter', false);
    }

    // Üst bardaki "Yağmur / Kar Başlat–Durdur" (M tuşu) butonu
    function togglePrecipitation() {
        const isWin = state.season === 'winter';
        const isActive = isWin
            ? (targetSnow > 0.05 || (state.snowIntensity || 0) > 0.15)
            : (targetRain > 0.05 || (state.rainIntensity || 0) > 0.15);

        if (isActive) {
            _enterPhase('clearing', 8.0);
            if (typeof showRadioToast === 'function') {
                showRadioToast(isWin ? '🌤️ Kar yağışı durduruldu — yerdeki karlar yavaşça eriyecek.' : '🌤️ Yağmur durduruldu — yollar kuruyor.');
            }
        } else {
            startPrecipitation();
            if (typeof showRadioToast === 'function') {
                showRadioToast(isWin ? '❄️ Kar yağışı başladı — kar yavaşça birikiyor.' : '🌧️ Yağmur başladı.');
            }
        }
        syncUI(true);
    }

    function reset() {
        state.rainIntensity = 0;
        state.snowIntensity = 0;
        state.cloudCover = state.season === 'winter' ? 0.18 : 0.14;
        state.groundWetness = 0;
        state.snowCover = 0;
        state.seasonMeltingToSummer = false;
        state.weather = 0;
        _lastMatSnow = -1;
        _lastEnvSnow = -1;
        _streamFrozen = false;
        _litterHidden = false;
        _sweepBlockedToast = false;
        _enterPhase('clear', state.season === 'winter' ? 28 : 50);
        if (typeof SnowField !== 'undefined' && SnowField.ready) {
            SnowField.clearAll();
            SnowField.setVisible(false);
        }
        if (typeof snowWorldGroup !== 'undefined' && snowWorldGroup) snowWorldGroup.visible = false;
        if (typeof clearWindshieldWeather === 'function') clearWindshieldWeather();
        if (typeof clearSnowSprayPool === 'function') clearSnowSprayPool();
        if (typeof applySnowMaterials === 'function') applySnowMaterials(0);
        if (typeof StreamWorld !== 'undefined' && typeof StreamWorld.syncWeather === 'function') StreamWorld.syncWeather(false);
        if (typeof roadLitterLeafIM !== 'undefined' && roadLitterLeafIM) roadLitterLeafIM.visible = true;
        if (typeof roadLitterTrashIM !== 'undefined' && roadLitterTrashIM) roadLitterTrashIM.visible = true;
        if (typeof audio !== 'undefined' && typeof audio.updateWeatherAudio === 'function') audio.updateWeatherAudio(0, 0, 0);
        syncContinuousAtmosphere();
        syncUI(true);
    }

    function syncUI(force) {
        _ensureSeasonButtons();
        const isWin = state.season === 'winter';
        const precipOn = isWin
            ? (targetSnow > 0.05 || (state.snowIntensity || 0) > 0.12)
            : (targetRain > 0.05 || (state.rainIntensity || 0) > 0.12);
        const key = `${state.season}|${precipOn ? 1 : 0}|${(state.snowCover || 0) > 0.06 ? 1 : 0}|${state.seasonMeltingToSummer ? 1 : 0}`;
        if (!force && key === _uiKey) return;
        _uiKey = key;

        const sBtn = document.getElementById('btn-season');
        if (sBtn) {
            sBtn.innerHTML = isWin
                ? '<span class="text-cyan-200 font-bold text-[11px] leading-none whitespace-nowrap">❄️ Kış</span>'
                : '<span class="text-amber-300 font-bold text-[11px] leading-none whitespace-nowrap">☀️ Yaz</span>';
            sBtn.title = isWin ? 'Mevsim: Kış (Yaza geçmek için tıkla)' : 'Mevsim: Yaz (Kışa geçmek için tıkla)';
        }
        const wBtn = document.getElementById('btn-weather');
        if (wBtn && typeof TOP_WEATHER_SVGS !== 'undefined') {
            const svgIdx = precipOn ? (isWin ? 2 : 1) : 0;
            wBtn.innerHTML = TOP_WEATHER_SVGS[svgIdx] || TOP_WEATHER_SVGS[0];
            wBtn.classList.toggle('ring-1', precipOn);
            wBtn.classList.toggle('ring-sky-400/70', precipOn && !isWin);
            wBtn.classList.toggle('ring-cyan-300/70', precipOn && isWin);
            wBtn.title = isWin
                ? (precipOn ? 'Kar Yağıyor — Durdurmak için tıkla (M)' : 'Kış • Açık — Kar Başlatmak için tıkla (M)')
                : (precipOn ? 'Yağmur Yağıyor — Durdurmak için tıkla (M)' : 'Yaz • Açık — Yağmur Başlatmak için tıkla (M)');
        }
        const wSetBtn = document.getElementById('set-weather-btn');
        if (wSetBtn) {
            wSetBtn.textContent = isWin
                ? (precipOn ? '❄️ Kar Yağıyor (Durdur)' : '🌤️ Kış Açık (Kar Başlat)')
                : (precipOn ? '🌧️ Yağmurlu (Durdur)' : '☀️ Yaz Açık (Yağmur Başlat)');
        }
        const sSetBtn = document.getElementById('set-season-btn');
        if (sSetBtn) sSetBtn.textContent = isWin ? '❄️ Mevsim: Kış (Yaz Yap)' : '☀️ Mevsim: Yaz (Kış Yap)';
    }

    function update(dt) {
        // 1. Otomatik dinamik faz ilerlemesi
        if (state.dynamicWeatherEnabled !== false) {
            phaseTimer -= dt;
            if (phaseTimer <= 0) {
                if (phase === 'clear') _enterPhase('gathering');
                else if (phase === 'gathering') _enterPhase('light');
                else if (phase === 'light') _enterPhase('precip');
                else if (phase === 'precip') _enterPhase('clearing');
                else _enterPhase('clear');
            }
        }

        // 2. Bulut, yağmur ve kar şiddetini yumuşakça hedefe yaklaştır
        const isWin = state.season === 'winter';
        const cloudRate = (phase === 'gathering' || phase === 'clearing') ? 0.08 : 0.14;
        state.cloudCover = clamp01(moveToward(state.cloudCover || 0, targetCloud, cloudRate, dt));

        // Yağış başlamadan önce bulutların biraz toplanmasını bekle
        const effTargetRain = (!isWin && state.cloudCover > 0.45) ? targetRain : 0.0;
        const effTargetSnow = (isWin && state.cloudCover > 0.45) ? targetSnow : 0.0;
        state.rainIntensity = clamp01(moveToward(state.rainIntensity || 0, effTargetRain, effTargetRain > (state.rainIntensity || 0) ? 0.18 : 0.24, dt));
        state.snowIntensity = clamp01(moveToward(state.snowIntensity || 0, effTargetSnow, effTargetSnow > (state.snowIntensity || 0) ? 0.18 : 0.24, dt));

        // 3. Kar birikme / yavaş erime / Kış->Yaz hızlı erime
        let dAccum = 0.0;
        let dMelt = 0.0;
        const fastSeasonMelt = (!isWin && (state.snowCover || 0) > 0.0005);
        state.seasonMeltingToSummer = fastSeasonMelt;

        if (state.snowIntensity > 0.02 && isWin) {
            // Kar yağarken sıfırlamadan mevcut kalınlığın üstüne birikir (~52 sn tam birikme)
            dAccum = (state.snowIntensity * dt) / FULL_ACCUM_SEC;
            state.snowCover = clamp01((state.snowCover || 0) + dAccum);
        } else if ((state.snowCover || 0) > 0.0005) {
            if (fastSeasonMelt) {
                dMelt = dt / SEASON_MELT_SEC;
            } else if (state.cloudCover < 0.72) {
                // Kar kesildi: hava açıldıkça çok yavaş erir (~3.5 dk)
                const sunFactor = state.timeOfDay === 2 ? 0.45 : (state.timeOfDay === 1 ? 0.75 : 1.0);
                dMelt = (dt / SLOW_MELT_SEC) * sunFactor;
            }
            state.snowCover = Math.max(0.0, (state.snowCover || 0) - dMelt);
            if (state.snowCover <= 0.001) {
                state.snowCover = 0.0;
                state.seasonMeltingToSummer = false;
                if (typeof SnowField !== 'undefined' && SnowField.ready) {
                    SnowField.clearAll();
                    SnowField.setVisible(false);
                }
            }
        }

        // 4. Zemin ıslaklığı: yağmurda hızla ıslanır, kar erirken nemli/ıslak kalır, kuru havada kurur
        let wetTarget = 0.0;
        if (state.rainIntensity > 0.02) {
            wetTarget = Math.min(1.0, 0.35 + state.rainIntensity * 0.65);
        } else if (dMelt > 0 && (state.snowCover || 0) > 0.01) {
            wetTarget = fastSeasonMelt ? 0.85 : 0.46;
        }
        const wetRate = wetTarget > (state.groundWetness || 0) ? (0.08 + state.rainIntensity * 0.14) : 0.036;
        state.groundWetness = clamp01(moveToward(state.groundWetness || 0, wetTarget, wetRate, dt));

        // 5. Geriye dönük uyumluluk için state.weather bayrağını eşitle
        state.weather = ((state.snowCover || 0) >= 0.10 || state.snowIntensity >= 0.10)
            ? 2
            : (state.rainIntensity >= 0.06 ? 1 : 0);

        // 6. SnowField zaman dilimli (32 satır/kare) birikme & erime güncellemesi
        if (typeof SnowField !== 'undefined' && SnowField.ready) {
            const showSnow = (state.snowCover || 0) > 0.006 || state.snowIntensity > 0.02;
            SnowField.setVisible(showSnow);
            if (typeof snowWorldGroup !== 'undefined' && snowWorldGroup) snowWorldGroup.visible = showSnow;
            if (showSnow && (dAccum > 0 || dMelt > 0)) {
                SnowField.stepDynamicCover(dAccum, dMelt, fastSeasonMelt);
            }
        }

        // 7. Yol süpürme & yer yaprakları (sadece kar kalınlaşınca durdurur)
        const thickSnow = (state.snowCover || 0) >= 0.18;
        if (thickSnow && state.sweeperActive) {
            state.sweeperActive = false;
            if (!_sweepBlockedToast && typeof showRadioToast === 'function') {
                _sweepBlockedToast = true;
                showRadioToast('❄️ Kar kalınlaştı — yol süpürme durduruldu.');
            }
            if (typeof updateMissionUI === 'function') updateMissionUI();
            if (typeof updateDockUI === 'function') updateDockUI();
        } else if (!thickSnow) {
            _sweepBlockedToast = false;
        }
        if (_litterHidden !== thickSnow) {
            _litterHidden = thickSnow;
            if (typeof roadLitterLeafIM !== 'undefined' && roadLitterLeafIM) roadLitterLeafIM.visible = !thickSnow;
            if (typeof roadLitterTrashIM !== 'undefined' && roadLitterTrashIM) roadLitterTrashIM.visible = !thickSnow;
        }

        // 8. Dünya materyalleri, dağlar, çatı karı & dere buzlanması
        if (Math.abs((state.snowCover || 0) - _lastMatSnow) >= 0.02 || ((state.snowCover || 0) === 0 && _lastMatSnow > 0)) {
            _lastMatSnow = state.snowCover || 0;
            if (typeof applySnowMaterials === 'function') applySnowMaterials(_lastMatSnow);
        }
        const wantFreeze = _streamFrozen ? ((state.snowCover || 0) >= 0.28) : ((state.snowCover || 0) >= 0.42);
        if (wantFreeze !== _streamFrozen) {
            _streamFrozen = wantFreeze;
            if (typeof StreamWorld !== 'undefined' && typeof StreamWorld.syncWeather === 'function') {
                StreamWorld.syncWeather(wantFreeze);
            }
        }
        if (Math.abs((state.snowCover || 0) - _lastEnvSnow) >= 0.35 || ((state.snowCover || 0) === 0 && _lastEnvSnow > 0.1)) {
            _lastEnvSnow = state.snowCover || 0;
            if (typeof updateEnvironmentMap === 'function' && typeof TIME_MODES !== 'undefined') {
                updateEnvironmentMap(TIME_MODES[state.timeOfDay] || TIME_MODES[0], _lastEnvSnow >= 0.35);
            }
        }

        // 9. Shader uniform'ları, gökyüzü, farlar ve ses geçişleri
        if (typeof winterShaderUniforms !== 'undefined') {
            if (winterShaderUniforms.uWinterAmount) winterShaderUniforms.uWinterAmount.value = state.snowCover || 0;
            if (winterShaderUniforms.uRainAmount) winterShaderUniforms.uRainAmount.value = state.rainIntensity || 0;
        }
        syncContinuousAtmosphere();

        _headlightTimer += dt;
        if (_headlightTimer >= 0.25) {
            _headlightTimer = 0;
            if (typeof syncHeadlightIntensity === 'function') syncHeadlightIntensity();
        }
        _audioTimer += dt;
        if (_audioTimer >= 0.15) {
            _audioTimer = 0;
            if (typeof audio !== 'undefined' && typeof audio.updateWeatherAudio === 'function') {
                audio.updateWeatherAudio(state.weather, state.rainIntensity, state.snowIntensity);
            }
        }
        syncUI(false);
    }

    return {
        setSeason,
        toggleSeason,
        togglePrecipitation,
        startPrecipitation,
        reset,
        update,
        syncUI,
        get phase() { return phase; }
    };
})();
