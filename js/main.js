/**
 * ============================================================
 * 12. MAIN BOOT & ANIMATION LOOP (AMASYA GLB EDITION)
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
    scene.background = new THREE.Color(0xd8e4ee);
    scene.fog = new THREE.FogExp2(0xd8e4ee, 0.00055);

    camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.25, 3200);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
    } else {
        renderer.outputEncoding = THREE.sRGBEncoding;
    }
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    hemiLight = new THREE.HemisphereLight(0xcfe4fa, 0x7b7565, 0.85);
    scene.add(hemiLight);

    const isMobile = window.innerWidth < 768;
    const shadowRes = isMobile ? 1024 : 2048;

    sunLight = new THREE.DirectionalLight(0xfff1d6, 2.4);
    sunLight.position.set(48, 68, 38);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = shadowRes;
    sunLight.shadow.mapSize.height = shadowRes;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 240;
    const d = 65;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0004;
    scene.add(sunLight);
    scene.add(sunLight.target);

    buildTextures();
    buildSkyAndClouds();
    buildTruckHierarchy();
    if (typeof loadBlenderVehicles === 'function') loadBlenderVehicles();
    bindControls(renderer.domElement);

    // Load Amasya GLB + colliders.json + InstancedMesh world
    loadAmasyaWorld();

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

        if (state.mapReady) {
            updateVehiclePhysics(dt, elapsed);
            if (typeof updateBlenderVehicles === 'function') updateBlenderVehicles(dt, elapsed);
            updateWorldAnimations(dt, elapsed);
            updateLandfillGate(dt, elapsed);
            updateHopperTrash(dt);
            updateDumpFallingTrash(dt);
            updateParticles(dt);
            checkInteractions();
        }
        updateCamera(dt);

        if (skyDomeMesh) {
            skyDomeMesh.position.set(vehicle.pos.x, 0, vehicle.pos.z);
        }

        clouds.forEach(c => {
            c.group.position.x += c.speed * dt;
            if (c.group.position.x > 1050) c.group.position.x = -1050;
        });

        // Shadow camera follows the truck across the entire Amasya map
        sunLight.position.set(vehicle.pos.x + 48, 68, vehicle.pos.z + 38);
        sunLight.target.position.copy(vehicle.pos);
        sunLight.target.updateMatrixWorld();

        if (state.lightsOn && beaconInnerBeam) {
            beaconInnerBeam.rotation.y += dt * 8.0;
        }
        const blinkOn = state.hazardsOn && (Math.floor(elapsed * 4.5) % 2 === 0);
        hazardLights.forEach(h => h.material.color.setHex(blinkOn ? 0xFF8F00 : 0x78350f));

        bins.forEach(b => {
            if (b.marker.visible) {
                b.marker.position.y = 2.6 + Math.sin(elapsed * 3.5 + b.id) * 0.22;
                b.marker.rotation.y += dt * 2.2;
            }
        });

        drawMiniMap();
        renderer.render(scene, camera);
    } catch (e) {
        console.error('Animate error:', e);
    }
}

try {
    bootGame();
} catch (err) {
    showFatalError('Başlatma hatası: ' + (err && err.message ? err.message : err));
}
