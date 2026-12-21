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
let hemiLightRef = null;

const TIME_MODES = [
    {
        // Balanced warm-sunlight / cool-shadow contrast (cinematic PC look, NOT washed out!)
        label: 'Gündüz', icon: '☀️',
        bg: 0x9fb5c7, fog: 0xc2b9ae, fogDens: 0.0022,
        sunColor: 0xffe2ba, sunInt: 1.18, sunPos: [72, 42, -52],
        hemiSky: 0x9ec0e6, hemiGround: 0x4b4238, hemiInt: 0.44,
        cloudCol: 0xede5dc, exposure: 0.80,
        stops: ['#2f5a8a', '#648db5', '#bfb9b0', '#dfd2c3'],
        envGround: '#3e3932',
        sunDiscCol: 0xfff1d6, sunDiscOpacity: 0.92,
        bloomThreshold: 0.92, bloomStrength: 0.16, bloomRadius: 0.42,
        stars: false, lampsOn: false, winGlow: 0.0
    },
    {
        // Rich dramatic Golden Hour sunset
        label: 'Akşamüstü', icon: '🌅',
        bg: 0xb9724f, fog: 0xba7855, fogDens: 0.0028,
        sunColor: 0xff9447, sunInt: 1.28, sunPos: [-92, 18, -36],
        hemiSky: 0xd19479, hemiGround: 0x352c32, hemiInt: 0.38,
        cloudCol: 0xe3a884, exposure: 0.82,
        stops: ['#22305a', '#693e66', '#c6664b', '#eab072'],
        envGround: '#322624',
        sunDiscCol: 0xffb36b, sunDiscOpacity: 0.95,
        bloomThreshold: 0.80, bloomStrength: 0.28, bloomRadius: 0.50,
        stars: false, lampsOn: true, winGlow: 0.65
    },
    {
        // Deep crisp indigo-navy night with glowing lamps & warm windows
        label: 'Gece', icon: '🌙',
        bg: 0x081120, fog: 0x0b1526, fogDens: 0.0033,
        sunColor: 0x7ca2d6, sunInt: 0.36, sunPos: [-58, 62, -48],
        hemiSky: 0x1d345c, hemiGround: 0x0f141b, hemiInt: 0.28,
        cloudCol: 0x19253a, exposure: 0.92,
        stops: ['#030710', '#0a1528', '#112039', '#1a2c47'],
        envGround: '#0d121a',
        sunDiscCol: 0xdce8fa, sunDiscOpacity: 0.78,
        bloomThreshold: 0.66, bloomStrength: 0.40, bloomRadius: 0.55,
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

function updateEnvironmentMap(mode) {
    if (!pmremGenerator || !renderer) return;
    try {
        const envScene = new THREE.Scene();
        const envTex = _makeSkyTex(mode.stops, mode.envGround);
        const envSphere = new THREE.Mesh(
            new THREE.SphereGeometry(40, 20, 14),
            new THREE.MeshBasicMaterial({ map: envTex, side: THREE.BackSide })
        );
        envScene.add(envSphere);

        // Bright sun/moon disc baked into envMap for sharp metallic & glass specular highlights!
        const sDir = new THREE.Vector3(mode.sunPos[0], mode.sunPos[1], mode.sunPos[2]).normalize();
        const sSpot = new THREE.Mesh(
            new THREE.SphereGeometry(3.2, 10, 8),
            new THREE.MeshBasicMaterial({ color: mode.sunDiscCol })
        );
        sSpot.position.copy(sDir).multiplyScalar(32);
        envScene.add(sSpot);

        const nextRT = pmremGenerator.fromScene(envScene, 0.04);
        if (currentEnvRT) currentEnvRT.dispose();
        currentEnvRT = nextRT;
        scene.environment = currentEnvRT.texture;
        envTex.dispose();
        envSphere.geometry.dispose();
        envSphere.material.dispose();
        sSpot.geometry.dispose();
        sSpot.material.dispose();
    } catch (e) {}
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

    cloudMatRef = new THREE.MeshStandardMaterial({ color: 0xede5dc, roughness: 0.96, metalness: 0.0 });
    for (let i = 0; i < 24; i++) {
        const cg = new THREE.Group();
        const puffs = 3 + (i % 3);
        for (let p = 0; p < puffs; p++) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(6.0 + Math.random() * 5.0, 10, 7), cloudMatRef);
            m.position.set((p - 1) * 6.5, (Math.random() - 0.5) * 1.8, (Math.random() - 0.5) * 4.0);
            m.scale.set(1.4, 0.48, 0.98);
            cg.add(m);
        }
        cg.position.set(-240 + Math.random() * 480, 68 + Math.random() * 26, -240 + Math.random() * 480);
        scene.add(cg);
        clouds.push({ group: cg, speed: 0.75 + Math.random() * 0.85 });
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

    if (sunLight) {
        sunLight.color.setHex(m.sunColor);
        sunLight.intensity = m.sunInt;
    }
    if (hemiLightRef) {
        hemiLightRef.color.setHex(m.hemiSky);
        hemiLightRef.groundColor.setHex(m.hemiGround);
        hemiLightRef.intensity = m.hemiInt;
    }

    if (bloomPass) {
        bloomPass.threshold = m.bloomThreshold;
        bloomPass.strength = m.bloomStrength;
        bloomPass.radius = m.bloomRadius;
    }

    // Bake fresh sky reflection map into scene.environment!
    updateEnvironmentMap(m);

    // Toggle street lamps & glowing windows (respecting per-material nightScale!)
    nightWindowMats.forEach(mat => {
        const scale = (mat.userData && mat.userData.nightScale !== undefined) ? mat.userData.nightScale : 0.78;
        mat.emissiveIntensity = m.winGlow * scale;
    });
    streetLampBulbMats.forEach(mat => {
        mat.color.setHex(m.lampsOn ? 0xfff3c4 : 0x64748b);
    });
    streetLampLights.forEach(pl => { pl.intensity = m.lampsOn ? (state.timeOfDay === 2 ? 2.1 : 0.90) : 0; });

    // Subtle night damp-asphalt specular sheen for headlights & amber beacons!
    if (typeof roadMatRef !== 'undefined' && roadMatRef) {
        roadMatRef.roughness = state.timeOfDay === 2 ? 0.62 : (state.timeOfDay === 1 ? 0.85 : 1.0);
        roadMatRef.envMapIntensity = state.timeOfDay === 2 ? 1.55 : 1.0;
        roadMatRef.needsUpdate = true;
    }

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
        btn.innerHTML = `<span class="text-sm leading-none">${m.icon}</span>`;
        btn.title = `Zaman: ${m.label} (T)`;
    }
}

function cycleTimeOfDay() {
    setTimeOfDay((state.timeOfDay + 1) % TIME_MODES.length);
}
