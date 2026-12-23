/**
 * ============================================================
 * 12. MAIN BOOT, PMREM ENVMAP, BLOOM & 60 FPS ANIMATION LOOP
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
    scene.background = new THREE.Color(0x9fb5c7);
    scene.fog = new THREE.FogExp2(0xc2b9ae, 0.0022);

    camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.35, 620);

    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    // PMREM Generator for real sky reflections on paint, chrome & glass
    try {
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
    } catch (e) {
        pmremGenerator = null;
    }

    // Optional selective UnrealBloomPass (safe fallback to standard render if unavailable)
    try {
        if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
            composer = new THREE.EffectComposer(renderer);
            const renderPass = new THREE.RenderPass(scene, camera);
            bloomPass = new THREE.UnrealBloomPass(
                new THREE.Vector2(window.innerWidth, window.innerHeight),
                0.16, 0.42, 0.92
            );
            composer.addPass(renderPass);
            composer.addPass(bloomPass);
        }
    } catch (e) {
        composer = null;
        bloomPass = null;
    }

    hemiLightRef = new THREE.HemisphereLight(0x8fb7e3, 0x524c44, 0.54);
    scene.add(hemiLightRef);

    // 2048x2048 PCFSoftShadowMap tracking the truck (dynamic frustum scaled by Graphics Quality preset)
    sunLight = new THREE.DirectionalLight(0xfff3e0, 1.42);
    sunLight.position.set(72, 46, -52);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 260;
    const d = 55;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.00035;
    sunLight.shadow.normalBias = 0.035;
    scene.add(sunLight);
    scene.add(sunLight.target);

    if (typeof window.setLoadingProgress === 'function') window.setLoadingProgress(20, 'Şehir ve ışıklar hazırlanıyor...');
    buildTextures();
    buildSkyAndClouds();
    if (typeof buildWeatherSystems === 'function') buildWeatherSystems();
    buildCity();
    if (typeof buildTireTrackPool === 'function') buildTireTrackPool();
    buildTruckHierarchy();
    if (typeof window.setLoadingProgress === 'function') window.setLoadingProgress(35, '3D araç modelleri yükleniyor (0/3)...');
    if (typeof loadBlenderVehicles === 'function') loadBlenderVehicles();
    setTimeout(() => {
        if (typeof window.hideLoadingScreen === 'function') window.hideLoadingScreen();
    }, 12000);
    setTimeOfDay(0);
    bindControls();
    updateMissionUI();
    if (typeof updateDockUI === 'function') updateDockUI();

    // Fixed mobile controls on coarse touch devices; desktop panel stays collapsible!
    if (typeof applyControlPanelMode === 'function') applyControlPanelMode();

    // Register PWA Service Worker with auto-update check (HTTPS / localhost only)
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol)) {
        const hadController = !!navigator.serviceWorker.controller;
        let refreshing = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
            if (hadController && !refreshing) {
                refreshing = true;
                location.reload();
            }
        });
        navigator.serviceWorker.register('./sw.js?v=1.8.1').then(reg => {
            if (reg.update) reg.update().catch(() => {});
        }).catch(() => {});
    }
    let deferredInstallPrompt = null;
    const installBtn = document.getElementById('btn-pwa-install');
    window.addEventListener('beforeinstallprompt', e => {
        e.preventDefault();
        deferredInstallPrompt = e;
        if (installBtn) installBtn.classList.remove('hidden');
    });
    if (installBtn) {
        installBtn.addEventListener('click', async () => {
            if (!deferredInstallPrompt) return;
            deferredInstallPrompt.prompt();
            try { await deferredInstallPrompt.userChoice; } catch (e) {}
            deferredInstallPrompt = null;
            installBtn.classList.add('hidden');
        });
    }
    window.addEventListener('appinstalled', () => {
        if (installBtn) installBtn.classList.add('hidden');
    });

    window.addEventListener('resize', () => {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        if (composer) composer.setSize(window.innerWidth, window.innerHeight);
        if (bloomPass) bloomPass.resolution.set(window.innerWidth, window.innerHeight);
    });

    clock = new THREE.Clock();
    animate();
}

let _fpsFrames = 0, _fpsAccum = 0;
function animate() {
    requestAnimationFrame(animate);
    try {
        const dt = Math.min(0.05, clock.getDelta());
        const elapsed = clock.elapsedTime;

        // Live FPS Counter badge updater
        if (state.showFps) {
            _fpsFrames++;
            _fpsAccum += Math.max(0.001, dt);
            if (_fpsAccum >= 0.35) {
                const fps = Math.round(_fpsFrames / _fpsAccum);
                const ms = Math.round((_fpsAccum / _fpsFrames) * 1000);
                const el = document.getElementById('fps-badge');
                if (el) {
                    el.textContent = `${fps} FPS • ${ms} ms`;
                    el.style.color = fps >= 50 ? '#4ade80' : (fps >= 30 ? '#fbbf24' : '#f87171');
                }
                _fpsFrames = 0; _fpsAccum = 0;
            }
        }

        updateVehiclePhysics(dt, elapsed);
        if (typeof updateFuelAttendant === 'function') updateFuelAttendant(dt, elapsed);
        if (typeof updateBlenderVehicles === 'function') updateBlenderVehicles(dt, elapsed);
        if (typeof updateActiveSequence === 'function') updateActiveSequence(dt);
        if (typeof updateLivingCity === 'function') updateLivingCity(dt);
        updateLandfillGate(dt, elapsed);
        updateHopperTrash(dt);
        updateDumpFallingTrash(dt);
        updateParticles(dt);
        if (typeof updateWeather === 'function') updateWeather(dt, elapsed);
        checkInteractions();
        updateCamera(dt, elapsed);

        // Shift timer starts once player accelerates
        if (!state.shiftStarted && Math.abs(vehicle.speed) > 0.35) state.shiftStarted = true;
        if (state.shiftStarted && !state.shiftDone) state.shiftTimer += dt;

        // Keep soft 2-layer sky clouds centered on camera with gentle opposing drift
        if (typeof cloudDomeHigh !== 'undefined' && cloudDomeHigh) {
            cloudDomeHigh.position.set(camera.position.x, 0, camera.position.z);
            cloudDomeHigh.rotation.y += dt * 0.0042;
        }
        if (typeof cloudDomeLow !== 'undefined' && cloudDomeLow) {
            cloudDomeLow.position.set(camera.position.x, 0, camera.position.z);
            cloudDomeLow.rotation.y -= dt * 0.0026;
        }

        const tod = TIME_MODES[state.timeOfDay] || TIME_MODES[0];
        const sunAnchor = vehicle.renderPos || vehicle.pos;
        sunLight.position.set(sunAnchor.x + tod.sunPos[0], tod.sunPos[1], sunAnchor.z + tod.sunPos[2]);
        sunLight.target.position.copy(sunAnchor);

        // Keep sky dome & sun centered cleanly on camera so horizon never shifts!
        if (skyDomeMesh) skyDomeMesh.position.set(camera.position.x, 0, camera.position.z);
        if (sunDiscMesh && sunHaloMesh) {
            const sDir = new THREE.Vector3(tod.sunPos[0], tod.sunPos[1], tod.sunPos[2]).normalize();
            sunDiscMesh.position.copy(camera.position).addScaledVector(sDir, 410);
            sunHaloMesh.position.copy(camera.position).addScaledVector(sDir, 395);
        }

        if (beaconInnerBeam) {
            beaconInnerBeam.visible = true;
            if (state.beaconOn) beaconInnerBeam.rotation.y += dt * 8.5;
        }
        const blinkPhase = Math.floor(elapsed * 4.5);
        const pulseOn = (blinkPhase % 2 === 0);
        const leftBlinkOn = pulseOn && (state.hazardsOn || state.turnSignal === -1);
        const rightBlinkOn = pulseOn && (state.hazardsOn || state.turnSignal === 1);
        const anyBlink = state.hazardsOn || state.turnSignal !== 0;
        hazardLights.forEach(h => h.material.color.setHex((leftBlinkOn || rightBlinkOn) ? 0xFF8F00 : 0x78350f));
        if (typeof updateHazardBlinkers === 'function') updateHazardBlinkers(leftBlinkOn, rightBlinkOn);
        // Relay tick-tock click when hazards OR turn signals are blinking!
        if (anyBlink && animate._lastBlinkPhase !== blinkPhase) {
            animate._lastBlinkPhase = blinkPhase;
            if (typeof audio.playBlinkerTick === 'function') audio.playBlinkerTick(pulseOn);
        }
        // Update sweeper litter pickup & sound
        if (typeof updateRoadLitter === 'function') updateRoadLitter(dt, elapsed);
        if (typeof audio.updateSweeperAudio === 'function') {
            audio.updateSweeperAudio(state.activeVehicle === 'sweeper' && state.sweeperActive, Math.abs(vehicle.speed));
        }

        bins.forEach(b => {
            if (b.marker.visible) {
                b.marker.position.y = 2.5 + Math.sin(elapsed * 3.5 + b.id) * 0.22;
                b.marker.rotation.y += dt * 2.2;
            }
        });

        drawMiniMap();
        if (typeof updateCockpitGPS === 'function') updateCockpitGPS();
        if (typeof updateCompass === 'function') updateCompass();
        if (typeof updateWaypointMarker === 'function') updateWaypointMarker();

        // Sync glowing dashboard rocker switches in cockpit view
        if (typeof cockpitSwitchMats !== 'undefined' && cockpitSwitchMats.hazard) {
            cockpitSwitchMats.hazard.color.setHex((leftBlinkOn && rightBlinkOn) ? 0xff3b30 : (state.hazardsOn ? 0x991b1b : 0x451212));
            cockpitSwitchMats.beacon.color.setHex(state.beaconOn ? 0xf59e0b : 0x4b330c);
            cockpitSwitchMats.lights.color.setHex(state.lightsOn ? 0x38bdf8 : 0x163144);
        }

        // Active long dual-bar pantograph windshield wipers + real-time rain/snow glass wiping!
        if (state.cameraMode === 3 && typeof cockpitWipers !== 'undefined' && cockpitWipers.length > 0) {
            if (state.weather === 1) {
                const sweep = 0.5 - 0.5 * Math.cos(elapsed * 4.4);
                cockpitWipers.forEach(w => {
                    const base = w.userData.baseZ || 0.04;
                    const maxSw = w.userData.sweepMax || 1.55;
                    w.rotation.z = base + sweep * maxSw;
                });
            } else if (state.weather === 2) {
                const sweep = 0.5 - 0.5 * Math.cos(elapsed * 2.2);
                cockpitWipers.forEach(w => {
                    const base = w.userData.baseZ || 0.04;
                    const maxSw = w.userData.sweepMax || 1.48;
                    w.rotation.z = base + sweep * maxSw;
                });
            } else {
                cockpitWipers.forEach(w => {
                    const target = w.userData.baseZ || 0.04;
                    w.rotation.z += (target - w.rotation.z) * Math.min(1, dt * 6);
                });
            }
            if (typeof windshieldWeatherMesh !== 'undefined' && windshieldWeatherMesh) {
                windshieldWeatherMesh.visible = (state.weather > 0);
            }
            if (state.weather > 0 && typeof updateWindshieldWeather === 'function') {
                updateWindshieldWeather(dt, state.weather, cockpitWipers);
            }
        }

        // Live 3-Mirror Round-Robin Render Pass (ONLY active when state.mirrorsEnabled && cockpit view -> 0 cost when OFF!)
        if (state.mirrorsEnabled && state.cameraMode === 3 && !state.isAnimating && rearMirrorRT && rearMirrorCamera) {
            animate._mf = ((animate._mf || 0) + 1) % 3;
            const activeRootM = (state.activeVehicle === 'sweeper' && typeof sweeperWorldRoot !== 'undefined' && sweeperWorldRoot)
                ? sweeperWorldRoot : truckRoot;
            if (activeRootM) activeRootM.updateMatrixWorld(true);
            const fwd = new THREE.Vector3(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
            const right = new THREE.Vector3(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));
            const prevTarget = renderer.getRenderTarget();
            const prevVis = cockpitInteriorGroup ? cockpitInteriorGroup.visible : false;
            if (cockpitInteriorGroup) cockpitInteriorGroup.visible = false;

            if (animate._mf === 0) {
                // High rear-mounted digital backup camera (wide downward perspective, authentic garbage truck monitor!)
                rearMirrorCamera.position.copy(vehicle.pos).addScaledVector(fwd, -3.75).add(new THREE.Vector3(0, 3.12, 0));
                rearMirrorCamera.lookAt(rearMirrorCamera.position.clone().addScaledVector(fwd, -16).add(new THREE.Vector3(0, -2.2, 0)));
                renderer.setRenderTarget(rearMirrorRT);
                renderer.clear();
                renderer.render(scene, rearMirrorCamera);
            } else if (animate._mf === 1 && leftMirrorRT && leftMirrorCamera) {
                // Left exterior side mirror pushed further outward so green compactor barely grazes edge & road fills view!
                leftMirrorCamera.position.copy(vehicle.pos).addScaledVector(fwd, 2.75).addScaledVector(right, 1.84).add(new THREE.Vector3(0, 2.42, 0));
                leftMirrorCamera.lookAt(leftMirrorCamera.position.clone().addScaledVector(fwd, -22).addScaledVector(right, 3.4).add(new THREE.Vector3(0, -1.1, 0)));
                renderer.setRenderTarget(leftMirrorRT);
                renderer.clear();
                renderer.render(scene, leftMirrorCamera);
            } else if (animate._mf === 2 && rightMirrorRT && rightMirrorCamera) {
                // Right exterior side mirror looking cleanly along right curb & dumpsters!
                rightMirrorCamera.position.copy(vehicle.pos).addScaledVector(fwd, 2.75).addScaledVector(right, -1.84).add(new THREE.Vector3(0, 2.42, 0));
                rightMirrorCamera.lookAt(rightMirrorCamera.position.clone().addScaledVector(fwd, -22).addScaledVector(right, -3.4).add(new THREE.Vector3(0, -1.1, 0)));
                renderer.setRenderTarget(rightMirrorRT);
                renderer.clear();
                renderer.render(scene, rightMirrorCamera);
            }

            renderer.setRenderTarget(prevTarget);
            if (cockpitInteriorGroup) cockpitInteriorGroup.visible = prevVis;
        }

        if (composer) composer.render();
        else renderer.render(scene, camera);
    } catch (e) {}
}

try {
    bootGame();
} catch (err) {
    showFatalError('Başlatma hatası: ' + (err && err.message ? err.message : err));
}
