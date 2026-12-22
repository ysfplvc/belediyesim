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

const WEATHER_MODES = [
    { label: 'Güneşli', icon: '🌤️', fogMult: 1.0, skyTint: null, roadRough: null },
    { label: 'Yağmurlu', icon: '🌧️', fogMult: 1.48, skyTint: 0x627385, roadRough: 0.36 },
    { label: 'Karlı', icon: '❄️', fogMult: 1.55, skyTint: 0x9fb3c6, roadRough: 0.78 }
];
let _rainData = null, _snowData = null;

function buildWeatherSystems() {
    // 1. Rain Streaks (tight camera-centered cylinder, 1400 crisp fine slanted streaks!)
    const rainCount = 1400;
    const rPos = new Float32Array(rainCount * 6);
    _rainData = [];
    for (let i = 0; i < rainCount; i++) {
        const rx = (Math.random() - 0.5) * 34;
        const ry = Math.random() * 20;
        const rz = (Math.random() - 0.5) * 34;
        const spd = 24 + Math.random() * 9;
        _rainData.push({ rx, ry, rz, spd, len: 0.65 + Math.random() * 0.45 });
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(rPos, 3));
    rainSystem = new THREE.LineSegments(
        rGeo,
        new THREE.LineBasicMaterial({ color: 0xbdd6ee, transparent: true, opacity: 0.38, depthWrite: false })
    );
    rainSystem.frustumCulled = false;
    rainSystem.visible = false;
    scene.add(rainSystem);

    // 2. Fine Crisp Drifting Snowflakes (tight camera-centered volume, 1200 delicate flakes!)
    const snowCount = 1200;
    const sPos = new Float32Array(snowCount * 3);
    _snowData = [];
    for (let i = 0; i < snowCount; i++) {
        _snowData.push({
            rx: (Math.random() - 0.5) * 38,
            ry: Math.random() * 20,
            rz: (Math.random() - 0.5) * 38,
            spd: 2.0 + Math.random() * 1.9,
            phase: Math.random() * Math.PI * 2
        });
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    snowSystem = new THREE.Points(
        sGeo,
        new THREE.PointsMaterial({
            color: 0xf4f8fc, map: Tex.snowFlake || null, size: 0.13,
            transparent: true, opacity: 0.82, depthWrite: false, sizeAttenuation: true
        })
    );
    snowSystem.frustumCulled = false;
    snowSystem.visible = false;
    scene.add(snowSystem);
}

function setWeather(modeIdx) {
    state.weather = ((modeIdx % WEATHER_MODES.length) + WEATHER_MODES.length) % WEATHER_MODES.length;
    const wm = WEATHER_MODES[state.weather];
    if (rainSystem) rainSystem.visible = (state.weather === 1);
    if (snowSystem) snowSystem.visible = (state.weather === 2);
    if (typeof snowWorldGroup !== 'undefined' && snowWorldGroup) {
        snowWorldGroup.visible = (state.weather === 2);
    }
    if (typeof windshieldWeatherMesh !== 'undefined' && windshieldWeatherMesh) {
        windshieldWeatherMesh.visible = (state.weather > 0);
    }
    if (state.weather === 0) {
        if (typeof clearWindshieldWeather === 'function') clearWindshieldWeather();
        if (typeof clearTireTracks === 'function') clearTireTracks();
    } else {
        if (typeof seedWindshieldWeather === 'function') seedWindshieldWeather(state.weather);
        if (state.weather === 2 && typeof tireTracksPool !== 'undefined' && tireTracksPool && tireTracksPool.mesh) {
            tireTracksPool.mesh.visible = true;
            if (typeof vehicle !== 'undefined' && vehicle.lastTrackPos) vehicle.lastTrackPos.set(9999, 0, 9999);
        } else if (typeof clearTireTracks === 'function') {
            clearTireTracks();
        }
    }

    // Bright frosty ground & snow-dusted mountain tint during snow (balanced, NOT clipped!)
    if (typeof groundMeshRef !== 'undefined' && groundMeshRef && groundMeshRef.material) {
        groundMeshRef.material.color.setHex(state.weather === 2 ? 0xe0eaf4 : 0xffffff);
    }

    // Re-apply time-of-day mood blended with weather atmosphere
    setTimeOfDay(state.timeOfDay);
    if (typeof audio !== 'undefined' && typeof audio.updateWeatherAudio === 'function') {
        audio.updateWeatherAudio(state.weather);
    }

    const wBtn = document.getElementById('btn-weather');
    if (wBtn) {
        wBtn.textContent = wm.icon;
        wBtn.title = `Hava: ${wm.label} (M)`;
    }
    const wSetBtn = document.getElementById('set-weather-btn');
    if (wSetBtn) wSetBtn.textContent = `${wm.icon} Hava: ${wm.label}`;
}

function cycleWeather() {
    setWeather((state.weather + 1) % WEATHER_MODES.length);
}

function updateWeather(dt, elapsed) {
    if (!camera) return;
    const cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
    if (state.weather === 1 && rainSystem && _rainData) {
        const attr = rainSystem.geometry.attributes.position;
        const arr = attr.array;
        for (let i = 0; i < _rainData.length; i++) {
            const p = _rainData[i];
            p.ry -= p.spd * dt;
            if (p.ry < -4) p.ry = 20;
            const wx = cx + p.rx, wy = cy + p.ry - 4, wz = cz + p.rz;
            const j = i * 6;
            arr[j]     = wx;
            arr[j + 1] = wy;
            arr[j + 2] = wz;
            arr[j + 3] = wx + 0.08;
            arr[j + 4] = wy + p.len;
            arr[j + 5] = wz + 0.06;
        }
        attr.needsUpdate = true;
    } else if (state.weather === 2 && snowSystem && _snowData) {
        const attr = snowSystem.geometry.attributes.position;
        const arr = attr.array;
        for (let i = 0; i < _snowData.length; i++) {
            const p = _snowData[i];
            p.ry -= p.spd * dt;
            p.rx += Math.sin(elapsed * 0.9 + p.phase) * 0.65 * dt;
            if (p.ry < -4) p.ry = 18;
            const j = i * 3;
            arr[j]     = cx + p.rx;
            arr[j + 1] = cy + p.ry - 4;
            arr[j + 2] = cz + p.rz;
        }
        attr.needsUpdate = true;
    }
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
    renderer.toneMappingExposure = m.exposure * (state.weather === 1 ? 0.90 : 1.0);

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

    // Subtle night / rain damp-asphalt specular sheen for headlights & amber beacons!
    if (typeof roadMatRef !== 'undefined' && roadMatRef) {
        let rVal = state.timeOfDay === 2 ? 0.62 : (state.timeOfDay === 1 ? 0.85 : 1.0);
        if (state.weather === 1) rVal = Math.min(rVal, 0.38); // wet shiny rain asphalt!
        else if (state.weather === 2) rVal = 0.88;
        roadMatRef.roughness = rVal;
        roadMatRef.color.setHex(state.weather === 2 ? 0xdde7f0 : 0xffffff);
        roadMatRef.envMapIntensity = state.weather === 1 ? 1.85 : (state.timeOfDay === 2 ? 1.55 : 1.0);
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
