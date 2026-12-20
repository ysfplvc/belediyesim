/**
 * ============================================================
 * 4. SKY DOME, DRIFTING CLOUDS, STARS & TIME OF DAY SYSTEM
 *    0: Gündüz  |  1: Akşamüstü (Golden Hour)  |  2: Gece
 * ============================================================
 */
let skyDomeMesh = null;
let skyStarPoints = null;
let cloudMatRef = null;
let hemiLightRef = null;
const TIME_MODES = [
    {
        // Warm, realistic golden-afternoon daylight (toned-down brightness, cinematic realism!)
        label: 'Gündüz', icon: '☀️',
        bg: 0xbfa896, fog: 0xbda998, fogDens: 0.0022,
        sunColor: 0xffddb2, sunInt: 0.86, sunPos: [56, 46, 36],
        hemiSky: 0xd8c6b2, hemiGround: 0x453f38, hemiInt: 0.40,
        cloudCol: 0xdfd2c6, exposure: 0.68,
        stops: ['#486685', '#879cae', '#d1b59c', '#dec5ad'],
        stars: false, lampsOn: false, winGlow: 0.0
    },
    {
        label: 'Akşamüstü', icon: '🌅',
        bg: 0xc27b56, fog: 0xbe7a58, fogDens: 0.0028,
        sunColor: 0xff9b50, sunInt: 0.96, sunPos: [-78, 20, 42],
        hemiSky: 0xe8a878, hemiGround: 0x3b3238, hemiInt: 0.36,
        cloudCol: 0xdfa888, exposure: 0.72,
        stops: ['#2c3a62', '#704568', '#c66a50', '#e3a66c'],
        stars: false, lampsOn: true, winGlow: 0.55
    },
    {
        label: 'Gece', icon: '🌙',
        bg: 0x0a1322, fog: 0x0d1728, fogDens: 0.0034,
        sunColor: 0x7e9cc8, sunInt: 0.28, sunPos: [-55, 58, -32],
        hemiSky: 0x1b2e4e, hemiGround: 0x10141a, hemiInt: 0.24,
        cloudCol: 0x1b263a, exposure: 0.82,
        stops: ['#040912', '#0b1628', '#122036', '#192840'],
        stars: true, lampsOn: true, winGlow: 1.15
    }
];

function _makeSkyTex(stops) {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 256;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, stops[0]);
    g.addColorStop(0.42, stops[1]);
    g.addColorStop(0.76, stops[2]);
    g.addColorStop(1.0, stops[3]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 256);
    return new THREE.CanvasTexture(c);
}

function buildSkyAndClouds() {
    skyDomeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(520, 28, 18),
        new THREE.MeshBasicMaterial({ map: _makeSkyTex(TIME_MODES[0].stops), side: THREE.BackSide, fog: false })
    );
    scene.add(skyDomeMesh);

    // Starfield for Night Mode
    const starCount = 900;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.random() * Math.PI * 0.44;
        const r = 340;
        starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
        starPos[i * 3 + 1] = Math.cos(phi) * r + 18;
        starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    skyStarPoints = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xf8fafc, size: 1.8, sizeAttenuation: true, fog: false })
    );
    skyStarPoints.visible = false;
    scene.add(skyStarPoints);

    cloudMatRef = new THREE.MeshStandardMaterial({ color: 0xedf3f8, roughness: 0.96, metalness: 0.0 });
    for (let i = 0; i < 22; i++) {
        const cg = new THREE.Group();
        const puffs = 3 + (i % 3);
        for (let p = 0; p < puffs; p++) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(5.5 + Math.random() * 4.5, 8, 6), cloudMatRef);
            m.position.set((p - 1) * 6.2, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 3.8);
            m.scale.set(1.35, 0.5, 0.95);
            cg.add(m);
        }
        cg.position.set(-220 + Math.random() * 440, 62 + Math.random() * 24, -220 + Math.random() * 440);
        scene.add(cg);
        clouds.push({ group: cg, speed: 0.8 + Math.random() * 0.9 });
    }
}

function setTimeOfDay(modeIdx) {
    state.timeOfDay = modeIdx % TIME_MODES.length;
    const m = TIME_MODES[state.timeOfDay];

    scene.background.setHex(m.bg);
    scene.fog.color.setHex(m.fog);
    scene.fog.density = m.fogDens;
    renderer.toneMappingExposure = m.exposure;

    if (skyDomeMesh) {
        if (skyDomeMesh.material.map) skyDomeMesh.material.map.dispose();
        skyDomeMesh.material.map = _makeSkyTex(m.stops);
        skyDomeMesh.material.needsUpdate = true;
    }
    if (skyStarPoints) skyStarPoints.visible = m.stars;
    if (cloudMatRef) cloudMatRef.color.setHex(m.cloudCol);

    if (sunLight) {
        sunLight.color.setHex(m.sunColor);
        sunLight.intensity = m.sunInt;
    }
    if (hemiLightRef) {
        hemiLightRef.color.setHex(m.hemiSky);
        hemiLightRef.groundColor.setHex(m.hemiGround);
        hemiLightRef.intensity = m.hemiInt;
    }

    // Toggle street lamps & glowing windows
    nightWindowMats.forEach(mat => { mat.emissiveIntensity = m.winGlow; });
    streetLampBulbMats.forEach(mat => {
        mat.color.setHex(m.lampsOn ? 0xfff3c4 : 0x64748b);
    });
    streetLampLights.forEach(pl => { pl.intensity = m.lampsOn ? (state.timeOfDay === 2 ? 1.8 : 0.75) : 0; });

    // Update HUD time button
    const btn = document.getElementById('btn-time');
    if (btn) btn.innerHTML = `<span>${m.icon}</span><span class="hidden sm:inline text-amber-200">${m.label}</span>`;
}

function cycleTimeOfDay() {
    setTimeOfDay((state.timeOfDay + 1) % TIME_MODES.length);
}
