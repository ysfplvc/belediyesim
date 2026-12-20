/**
 * ============================================================
 * 12. MAIN BOOT & ANIMATION LOOP
 * ============================================================
 */
let clock;
function bootGame() {
    if (typeof THREE === 'undefined') {
        showFatalError('Three.js kütüphanesi yüklenemedi. İnternet bağlantınızı kontrol edip "Tekrar Dene" butonuna basın.');
        return;
    }
    const container = document.getElementById('game-container');
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9cbcd4);
    scene.fog = new THREE.FogExp2(0xa6c1d6, 0.0040);

    camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.2, 340);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.88;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const hemiLight = new THREE.HemisphereLight(0xcfe4f5, 0x6b675c, 0.44);
    scene.add(hemiLight);

    const isMobile = window.innerWidth < 768;
    const shadowRes = isMobile ? 1024 : 2048;

    sunLight = new THREE.DirectionalLight(0xfff4e0, 1.05);
    sunLight.position.set(34, 54, 26);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = shadowRes;
    sunLight.shadow.mapSize.height = shadowRes;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 180;
    const d = 54;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    buildTextures();
    buildSkyAndClouds();
    buildCity();
    buildTruckHierarchy();
    if (typeof loadBlenderVehicles === 'function') loadBlenderVehicles();
    bindControls(renderer.domElement);
    updateMissionUI();

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
    });

    clock = new THREE.Clock();
    animate();
}

function animate() {
    requestAnimationFrame(animate);
    try {
        const dt = Math.min(0.05, clock.getDelta());
        const elapsed = clock.elapsedTime;

        updateVehiclePhysics(dt, elapsed);
        if (typeof updateBlenderVehicles === 'function') updateBlenderVehicles(dt, elapsed);
        updateLandfillGate(dt, elapsed);
        updateHopperTrash(dt);
        updateDumpFallingTrash(dt);
        updateParticles(dt);
        checkInteractions();
        updateCamera(dt);

        clouds.forEach(c => {
            c.group.position.x += c.speed * dt;
            if (c.group.position.x > 160) c.group.position.x = -160;
        });

        sunLight.position.set(vehicle.pos.x + 34, 54, vehicle.pos.z + 26);
        sunLight.target.position.copy(vehicle.pos);

        if (state.lightsOn && beaconInnerBeam) {
            beaconInnerBeam.rotation.y += dt * 8.0;
        }
        const blinkOn = state.hazardsOn && (Math.floor(elapsed * 4.5) % 2 === 0);
        hazardLights.forEach(h => h.material.color.setHex(blinkOn ? 0xFF8F00 : 0x78350f));

        bins.forEach(b => {
            if (b.marker.visible) {
                b.marker.position.y = 2.4 + Math.sin(elapsed * 3.5 + b.id) * 0.2;
                b.marker.rotation.y += dt * 2.2;
            }
        });

        drawMiniMap();
        renderer.render(scene, camera);
    } catch (e) {}
}

try {
    bootGame();
} catch (err) {
    showFatalError('Başlatma hatası: ' + (err && err.message ? err.message : err));
}
