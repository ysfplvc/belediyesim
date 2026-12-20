/**
 * ============================================================
 * 4. SKY DOME, TIME-OF-DAY LIGHTING & DRIFTING CLOUDS
 * ============================================================
 */
function makeSkyGradientTexture(topHex, midHex, horizonHex) {
    const c = document.createElement('canvas');
    c.width = 32;
    c.height = 256;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0.0, topHex);
    grad.addColorStop(0.38, midHex);
    grad.addColorStop(0.54, horizonHex);
    grad.addColorStop(1.0, horizonHex);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 32, 256);
    const tex = new THREE.CanvasTexture(c);
    if ('encoding' in tex && THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
}

const skyTextures = {};

function buildSkyAndClouds() {
    skyTextures.day = makeSkyGradientTexture('#5E9AD4', '#94BFE6', '#DCE8F2');
    skyTextures.sunset = makeSkyGradientTexture('#2C3F6B', '#C96E4B', '#F4B97A');
    skyTextures.night = makeSkyGradientTexture('#081020', '#13203A', '#1E2E4D');

    skyDomeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(2800, 24, 16),
        new THREE.MeshBasicMaterial({ map: skyTextures.day, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    scene.add(skyDomeMesh);

    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.96, metalness: 0.0 });
    for (let i = 0; i < 24; i++) {
        const cg = new THREE.Group();
        const puffs = 3 + (i % 3);
        for (let p = 0; p < puffs; p++) {
            const m = new THREE.Mesh(new THREE.SphereGeometry(14 + (i % 5) * 3.5, 8, 6), cloudMat);
            m.position.set((p - 1) * 16, ((i + p) % 3 - 1) * 3.5, ((p * 7) % 5 - 2) * 5);
            m.scale.set(1.4, 0.48, 0.95);
            cg.add(m);
        }
        cg.position.set(-950 + Math.random() * 1900, 180 + Math.random() * 75, -850 + Math.random() * 1700);
        scene.add(cg);
        clouds.push({ group: cg, speed: 1.8 + Math.random() * 2.2 });
    }
}

function applyTimeOfDay(modeIndex) {
    state.timeMode = ((modeIndex % TIME_MODES.length) + TIME_MODES.length) % TIME_MODES.length;
    const iconEl = document.getElementById('time-icon');
    const lblEl = document.getElementById('time-label');

    if (state.timeMode === 0) {
        // Gündüz (Afternoon daylight)
        if (skyDomeMesh) { skyDomeMesh.material.map = skyTextures.day; skyDomeMesh.material.needsUpdate = true; }
        scene.background = new THREE.Color(0xd8e4ee);
        scene.fog = new THREE.FogExp2(0xd8e4ee, 0.00055);
        if (hemiLight) { hemiLight.color.setHex(0xcfe4fa); hemiLight.groundColor.setHex(0x7b7565); hemiLight.intensity = 0.85; }
        if (sunLight) { sunLight.color.setHex(0xfff1d6); sunLight.intensity = 2.4; }
        if (renderer) renderer.toneMappingExposure = 1.0;
        if (lampHeadMat) { lampHeadMat.emissive.setHex(0xffd27d); lampHeadMat.emissiveIntensity = 0.05; }
        state.lightsOn = false;
        if (iconEl) iconEl.textContent = '☀️';
        if (lblEl) lblEl.textContent = 'Gündüz';
    } else if (state.timeMode === 1) {
        // Gün Batımı (Golden sunset)
        if (skyDomeMesh) { skyDomeMesh.material.map = skyTextures.sunset; skyDomeMesh.material.needsUpdate = true; }
        scene.background = new THREE.Color(0xd99b72);
        scene.fog = new THREE.FogExp2(0xd99b72, 0.00068);
        if (hemiLight) { hemiLight.color.setHex(0xf5b889); hemiLight.groundColor.setHex(0x4d3c35); hemiLight.intensity = 0.65; }
        if (sunLight) { sunLight.color.setHex(0xff9b4a); sunLight.intensity = 2.05; }
        if (renderer) renderer.toneMappingExposure = 0.96;
        if (lampHeadMat) { lampHeadMat.emissive.setHex(0xffc966); lampHeadMat.emissiveIntensity = 1.5; }
        state.lightsOn = true;
        if (iconEl) iconEl.textContent = '🌇';
        if (lblEl) lblEl.textContent = 'Gün Batımı';
    } else {
        // Gece (Night with warm street lamps & truck headlights)
        if (skyDomeMesh) { skyDomeMesh.material.map = skyTextures.night; skyDomeMesh.material.needsUpdate = true; }
        scene.background = new THREE.Color(0x111b2e);
        scene.fog = new THREE.FogExp2(0x111b2e, 0.00090);
        if (hemiLight) { hemiLight.color.setHex(0x4b6896); hemiLight.groundColor.setHex(0x1c2029); hemiLight.intensity = 0.38; }
        if (sunLight) { sunLight.color.setHex(0x88aad4); sunLight.intensity = 0.55; }
        if (renderer) renderer.toneMappingExposure = 0.92;
        if (lampHeadMat) { lampHeadMat.emissive.setHex(0xffcc66); lampHeadMat.emissiveIntensity = 2.8; }
        state.lightsOn = true;
        if (iconEl) iconEl.textContent = '🌙';
        if (lblEl) lblEl.textContent = 'Gece';
    }

    headlights.forEach(h => { h.visible = state.lightsOn; });
    if (beaconInnerBeam) beaconInnerBeam.visible = state.lightsOn;
}
