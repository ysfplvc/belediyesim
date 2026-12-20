/**
 * ============================================================
 * 12. MAIN BOOT & 60 FPS ANIMATION LOOP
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
    scene.background = new THREE.Color(0x99bcd6);
    scene.fog = new THREE.FogExp2(0xa2bfd4, 0.0024);

    camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.35, 580);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.68;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    hemiLightRef = new THREE.HemisphereLight(0xcfe6f8, 0x6b675c, 0.48);
    scene.add(hemiLightRef);

    // 2048x2048 shadow map tracking ~70m around the truck for razor-sharp shadows at 60 FPS
    sunLight = new THREE.DirectionalLight(0xfff5e2, 1.05);
    sunLight.position.set(38, 62, 28);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 220;
    const d = 38;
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
    setTimeOfDay(0);
    bindControls();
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
        if (typeof updateActiveSequence === 'function') updateActiveSequence(dt);
        if (typeof updateLivingCity === 'function') updateLivingCity(dt);
        updateLandfillGate(dt, elapsed);
        updateHopperTrash(dt);
        updateDumpFallingTrash(dt);
        updateParticles(dt);
        checkInteractions();
        updateCamera(dt);

        clouds.forEach(c => {
            c.group.position.x += c.speed * dt;
            if (c.group.position.x > 220) c.group.position.x = -220;
        });

        const tod = TIME_MODES[state.timeOfDay] || TIME_MODES[0];
        sunLight.position.set(vehicle.pos.x + tod.sunPos[0], tod.sunPos[1], vehicle.pos.z + tod.sunPos[2]);
        sunLight.target.position.copy(vehicle.pos);

        if (state.lightsOn && beaconInnerBeam) {
            beaconInnerBeam.rotation.y += dt * 8.5;
        }
        const blinkOn = state.hazardsOn && (Math.floor(elapsed * 4.5) % 2 === 0);
        hazardLights.forEach(h => h.material.color.setHex(blinkOn ? 0xFF8F00 : 0x78350f));

        bins.forEach(b => {
            if (b.marker.visible) {
                b.marker.position.y = 2.5 + Math.sin(elapsed * 3.5 + b.id) * 0.22;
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
