/**
 * ============================================================
 * 12. MAIN BOOT, PMREM ENVMAP, BLOOM & 60 FPS ANIMATION LOOP
 * ============================================================
 */
let clock;
let outputPass = null;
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

    let _isSlowMsaaGpu = false;
    try {
        const probeCanvas = document.createElement('canvas');
        const glProbe = probeCanvas.getContext('webgl') || probeCanvas.getContext('experimental-webgl');
        if (glProbe) {
            const dbg = glProbe.getExtension('WEBGL_debug_renderer_info');
            const rStr = dbg ? String(glProbe.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : '';
            _isSlowMsaaGpu = /Intel.*(HD Graphics|UHD Graphics 6)|SwiftShader|Microsoft Basic/i.test(rStr);
            const loseExt = glProbe.getExtension('WEBGL_lose_context');
            if (loseExt) loseExt.loseContext();
        }
    } catch (e) {}

    renderer = new THREE.WebGLRenderer({ antialias: !_isSlowMsaaGpu, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.info.autoReset = false;
    container.appendChild(renderer.domElement);

    // PMREM Generator for real sky reflections on paint, chrome & glass
    try {
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        pmremGenerator.compileEquirectangularShader();
    } catch (e) {
        pmremGenerator = null;
    }

    // Selective UnrealBloomPass + exact ACES/sRGB output pass (prevents r128 linear-darkening when Bloom is ON!)
    try {
        if (THREE.EffectComposer && THREE.RenderPass && THREE.UnrealBloomPass) {
            // Bloom acikken sahne ara hedefe cizilir; 4x MSAA olmazsa ince cerceve/ayna kenarlari titrer
            let aaTarget;
            if (renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget && !_isSlowMsaaGpu) {
                const px = renderer.getDrawingBufferSize(new THREE.Vector2());
                aaTarget = new THREE.WebGLMultisampleRenderTarget(px.x, px.y, {
                    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat
                });
                aaTarget.samples = 4;
            }
            composer = new THREE.EffectComposer(renderer, aaTarget);
            composer.setPixelRatio(renderer.getPixelRatio());
            composer.setSize(window.innerWidth, window.innerHeight);
            const renderPass = new THREE.RenderPass(scene, camera);
            bloomPass = new THREE.UnrealBloomPass(
                new THREE.Vector2(window.innerWidth, window.innerHeight),
                0.16, 0.42, 0.92
            );
            composer.addPass(renderPass);
            composer.addPass(bloomPass);
            if (THREE.ShaderPass) {
                outputPass = new THREE.ShaderPass({
                    uniforms: {
                        tDiffuse: { value: null },
                        uExposure: { value: 1.06 }
                    },
                    vertexShader: `
                        varying vec2 vUv;
                        void main() {
                            vUv = uv;
                            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                        }
                    `,
                    fragmentShader: `
                        uniform sampler2D tDiffuse;
                        uniform float uExposure;
                        varying vec2 vUv;
                        vec3 _aces(vec3 x) {
                            return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
                        }
                        vec3 _linToSrgb(vec3 c) {
                            return mix(pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) * 1.055 - 0.055, c * 12.92, step(c, vec3(0.0031308)));
                        }
                        void main() {
                            vec4 texel = texture2D(tDiffuse, vUv);
                            vec3 col = _aces(texel.rgb * uExposure * 0.85);
                            gl_FragColor = vec4(_linToSrgb(col), texel.a);
                        }
                    `
                });
                composer.addPass(outputPass);
            }
        }
    } catch (e) {
        composer = null;
        bloomPass = null;
        outputPass = null;
    }

    hemiLightRef = new THREE.HemisphereLight(0x8fb7e3, 0x524c44, 0.54);
    scene.add(hemiLightRef);

    // Directional Sun ShadowMap (size & frustum managed live by applyGraphicsQuality)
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
    if (typeof DynamicWeather !== 'undefined') DynamicWeather.syncUI(true);
    bindControls();
    PadControl.bind();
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
        navigator.serviceWorker.register('./sw.js?v=1.9.2').then(reg => {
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
        if (typeof applyGraphicsQuality === 'function') {
            applyGraphicsQuality();
        } else {
            renderer.setSize(window.innerWidth, window.innerHeight);
            if (composer) composer.setSize(window.innerWidth, window.innerHeight);
        }
        if (bloomPass) bloomPass.resolution.set(window.innerWidth, window.innerHeight);
        if (typeof applyControlPanelMode === 'function') applyControlPanelMode();
    });

    clock = new THREE.Clock();
    animate();
}

let _fpsFrames = 0, _fpsAccum = 0;
let _wiperGlassKey = '';
let _nextRenderTime = 0;
let _miniMapAccum = 1.0;
let _blinkT = 0;
let _lampPoolAccum = 1.0;
const _animSunDir = new THREE.Vector3();
const _animMirFwd = new THREE.Vector3();
const _animMirRight = new THREE.Vector3();
const _animMirLook = new THREE.Vector3();

function animate(now) {
    requestAnimationFrame(animate);
    const fpsCap = (typeof state !== 'undefined' && state.fpsLimit) ? state.fpsLimit : 60;
    if (fpsCap > 0 && typeof now === 'number') {
        const targetInterval = 1000 / fpsCap;
        if (_nextRenderTime === 0) _nextRenderTime = now;
        if (now + 2.0 < _nextRenderTime) return;
        _nextRenderTime = Math.max(now - targetInterval, _nextRenderTime + targetInterval);
    }
    try {
        const rawDt = clock.getDelta();
        const dt = Math.min(0.05, rawDt);
        const elapsed = clock.elapsedTime;

        PadControl.update(dt);
        Garage.update(dt);
        updateVehiclePhysics(dt, elapsed);
        if (typeof updateFuelAttendant === 'function') updateFuelAttendant(dt, elapsed);
        if (typeof updateBlenderVehicles === 'function') updateBlenderVehicles(dt, elapsed);
        if (typeof ExtraVehicles !== 'undefined') ExtraVehicles.update(dt, elapsed);
        if (typeof updateActiveSequence === 'function') updateActiveSequence(dt);
        if (typeof updateLivingCity === 'function') updateLivingCity(dt);
        if (typeof CityExtras !== 'undefined' && typeof CityExtras.update === 'function') {
            CityExtras.update(dt, elapsed);
        }
        updateLandfillGate(dt, elapsed);
        updateHopperTrash(dt);
        DumpTrash.update(dt);
        updateParticles(dt);
        if (typeof DynamicWeather !== 'undefined') DynamicWeather.update(dt);
        if (typeof updateWeather === 'function') updateWeather(dt, elapsed);
        if (typeof updateDynamicTime === 'function') updateDynamicTime(dt);
        if (typeof updateWashStation === 'function') updateWashStation(dt);
        if (typeof StreamWorld !== 'undefined' && typeof StreamWorld.update === 'function') StreamWorld.update(dt);
        if (typeof TrainWorld !== 'undefined' && typeof TrainWorld.update === 'function') TrainWorld.update(dt, elapsed);
        checkInteractions();
        updateCamera(dt, elapsed);
        if (typeof updateCabCharm === 'function') updateCabCharm();
        if (typeof updateParkSensorUI === 'function') updateParkSensorUI();
        CabRadio.update();
        if (typeof audio.updateAmbientEnvironment === 'function') {
            audio.updateAmbientEnvironment(vehicle.pos.x, vehicle.pos.z, state.timeOfDay || 0, state.weather || 0, dt);
        }

        // Shift timer starts once player accelerates
        if (!state.shiftStarted && !Garage.running && Math.abs(vehicle.speed) > 0.35) state.shiftStarted = true;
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
        const sunPos = (typeof getActiveSunPos === 'function') ? getActiveSunPos() : tod.sunPos;
        const sunAnchor = vehicle.renderPos || vehicle.pos;
        sunLight.position.set(sunAnchor.x + sunPos[0], sunPos[1], sunAnchor.z + sunPos[2]);
        sunLight.target.position.copy(sunAnchor);

        // Keep sky dome & sun centered cleanly on camera (zero per-frame allocation)
        if (skyDomeMesh) skyDomeMesh.position.set(camera.position.x, 0, camera.position.z);
        if (sunDiscMesh && sunHaloMesh) {
            _animSunDir.set(sunPos[0], sunPos[1], sunPos[2]).normalize();
            sunDiscMesh.position.copy(camera.position).addScaledVector(_animSunDir, 410);
            sunHaloMesh.position.copy(camera.position).addScaledVector(_animSunDir, 395);
        }

        // Sinyal rolesi: dakikada 90 yanip sonme; dugmeye basilinca yanik baslar, tum lambalar ve tik sesi ayni anda
        const anyBlink = state.hazardsOn || state.turnSignal !== 0;
        _blinkT = anyBlink ? _blinkT + dt : 0;
        const blinkPhase = anyBlink ? Math.floor(_blinkT * 3) : -1;
        const pulseOn = state.blinkOn = anyBlink && blinkPhase % 2 === 0;
        const leftBlinkOn = pulseOn && (state.hazardsOn || state.turnSignal === -1);
        const rightBlinkOn = pulseOn && (state.hazardsOn || state.turnSignal === 1);
        hazardLights.forEach(h => h.material.color.setHex((leftBlinkOn || rightBlinkOn) ? 0xFF8F00 : 0x78350f));
        if (typeof updateHazardBlinkers === 'function') updateHazardBlinkers(leftBlinkOn, rightBlinkOn);
        if (animate._lastBlinkPhase !== blinkPhase) {
            animate._lastBlinkPhase = blinkPhase;
            if (anyBlink && typeof audio.playBlinkerTick === 'function') audio.playBlinkerTick(pulseOn);
        }
        if (typeof updateRoadLitter === 'function') updateRoadLitter(dt, elapsed);
        if (typeof audio.updateSweeperAudio === 'function') {
            const scraping = state.activeVehicle === 'snowplow' && blenderPlow.up < 0.15 && vehicle.speed > 0.5;
            audio.updateSweeperAudio(scraping || (state.activeVehicle === 'sweeper' && state.sweeperActive), Math.abs(vehicle.speed));
        }

        bins.forEach(b => {
            if (b.marker.visible) {
                b.marker.position.y = 2.5 + Math.sin(elapsed * 3.5 + b.id) * 0.22;
                b.marker.rotation.y += dt * 2.2;
            }
        });

        _miniMapAccum += dt;
        if (_miniMapAccum >= 0.066) {
            _miniMapAccum = 0;
            drawMiniMap();
            if (typeof updateCockpitGPS === 'function') updateCockpitGPS();
        }
        _lampPoolAccum += dt;
        if (_lampPoolAccum >= 0.25) {
            _lampPoolAccum = 0;
            if (typeof updateNearestLampLights === 'function') updateNearestLampLights();
        }
        if (typeof updateCompass === 'function') updateCompass();
        if (typeof updateWaypointMarker === 'function') updateWaypointMarker();

        if (typeof cockpitSwitchMats !== 'undefined' && cockpitSwitchMats.hazard) {
            cockpitSwitchMats.hazard.color.setHex((leftBlinkOn && rightBlinkOn) ? 0xff3b30 : (state.hazardsOn ? 0x991b1b : 0x451212));
            cockpitSwitchMats.beacon.color.setHex(state.beaconOn ? 0xf59e0b : 0x4b330c);
            cockpitSwitchMats.lights.color.setHex(state.lightsOn ? 0x38bdf8 : 0x163144);
        }

        if (typeof cockpitWipers !== 'undefined' && cockpitWipers.length > 0) {
            // Silecekler ve cam kirlenmesi/temizlenmesi tum kameralarda senkron ilerler;
            // yalnizca arac degistiginde eski aracin silecek aci izi sifirlanir.
            if (_wiperGlassKey !== state.activeVehicle) {
                _wiperGlassKey = state.activeVehicle;
                if (typeof resetWindshieldWiperTrail === 'function') resetWindshieldWiperTrail();
            }
            const showGlass = (typeof hasWindshieldWeatherResidue === 'function')
                ? hasWindshieldWeatherResidue()
                : (state.weather > 0);
            const showCockpitGlass = (state.cameraMode === 3 && showGlass);
            if (typeof windshieldWeatherMesh !== 'undefined' && windshieldWeatherMesh) {
                windshieldWeatherMesh.visible = showCockpitGlass;
            }
            if (typeof sideWindowWeatherMeshes !== 'undefined' && sideWindowWeatherMeshes.length > 0) {
                for (let i = 0; i < sideWindowWeatherMeshes.length; i++) {
                    if (sideWindowWeatherMeshes[i]) sideWindowWeatherMeshes[i].visible = showCockpitGlass;
                }
            }
            if (showGlass && typeof updateWindshieldWeather === 'function') {
                updateWindshieldWeather(dt, state.weather, cockpitWipers, state.rainIntensity, state.snowIntensity);
            }
        }

        renderer.info.reset();

        // Live 3-Mirror Round-Robin Render Pass (zero per-frame allocation)
        if (state.mirrorsEnabled && state.cameraMode === 3 && !state.isAnimating && rearMirrorRT && rearMirrorCamera) {
            animate._mf = ((animate._mf || 0) + 1) % 3;
            const activeRootM = getActiveVehicleRoot();
            if (activeRootM) activeRootM.updateMatrixWorld(true);
            _animMirFwd.set(Math.sin(vehicle.heading), 0, Math.cos(vehicle.heading));
            _animMirRight.set(Math.cos(vehicle.heading), 0, -Math.sin(vehicle.heading));
            const prevTarget = renderer.getRenderTarget();
            const prevVis = cockpitInteriorGroup ? cockpitInteriorGroup.visible : false;
            if (cockpitInteriorGroup) cockpitInteriorGroup.visible = false;

            if (animate._mf === 0) {
                rearMirrorCamera.position.copy(vehicle.pos).addScaledVector(_animMirFwd, -3.75);
                rearMirrorCamera.position.y += 3.12;
                _animMirLook.copy(rearMirrorCamera.position).addScaledVector(_animMirFwd, -16);
                _animMirLook.y -= 2.2;
                rearMirrorCamera.lookAt(_animMirLook);
                renderer.setRenderTarget(rearMirrorRT);
                renderer.clear();
                renderer.render(scene, rearMirrorCamera);
            } else if (animate._mf === 1 && leftMirrorRT && leftMirrorCamera) {
                leftMirrorCamera.position.copy(vehicle.pos).addScaledVector(_animMirFwd, 2.75).addScaledVector(_animMirRight, 1.84);
                leftMirrorCamera.position.y += 2.42;
                _animMirLook.copy(leftMirrorCamera.position).addScaledVector(_animMirFwd, -22).addScaledVector(_animMirRight, 3.4);
                _animMirLook.y -= 1.1;
                leftMirrorCamera.lookAt(_animMirLook);
                renderer.setRenderTarget(leftMirrorRT);
                renderer.clear();
                renderer.render(scene, leftMirrorCamera);
            } else if (animate._mf === 2 && rightMirrorRT && rightMirrorCamera) {
                rightMirrorCamera.position.copy(vehicle.pos).addScaledVector(_animMirFwd, 2.75).addScaledVector(_animMirRight, -1.84);
                rightMirrorCamera.position.y += 2.42;
                _animMirLook.copy(rightMirrorCamera.position).addScaledVector(_animMirFwd, -22).addScaledVector(_animMirRight, -3.4);
                _animMirLook.y -= 1.1;
                rightMirrorCamera.lookAt(_animMirLook);
                renderer.setRenderTarget(rightMirrorRT);
                renderer.clear();
                renderer.render(scene, rightMirrorCamera);
            }

            renderer.setRenderTarget(prevTarget);
            if (cockpitInteriorGroup) cockpitInteriorGroup.visible = prevVis;
        }

        if (composer && bloomPass && state.bloomEnabled) {
            if (outputPass && outputPass.uniforms && outputPass.uniforms.uExposure) {
                outputPass.uniforms.uExposure.value = renderer.toneMappingExposure || 1.06;
            }
            composer.render();
        } else {
            renderer.render(scene, camera);
        }

        // Live FPS + Draw Call + Triangle Counter badge updater
        if (state.showFps) {
            _fpsFrames++;
            _fpsAccum += Math.max(0.001, Math.min(0.5, rawDt));
            if (_fpsAccum >= 0.35) {
                const fps = Math.round(_fpsFrames / _fpsAccum);
                const ms = Math.round((_fpsAccum / _fpsFrames) * 1000);
                const dc = renderer.info && renderer.info.render ? renderer.info.render.calls : 0;
                const triK = renderer.info && renderer.info.render ? Math.round(renderer.info.render.triangles / 1000) : 0;
                const el = document.getElementById('fps-badge');
                if (el) {
                    el.textContent = `${fps} FPS • ${ms} ms • ${dc} DC • ${triK}K tri`;
                    el.style.color = fps >= 45 ? '#4ade80' : (fps >= 30 ? '#fbbf24' : '#f87171');
                }
                _fpsFrames = 0; _fpsAccum = 0;
            }
        }
    } catch (e) {}
}

try {
    bootGame();
} catch (err) {
    showFatalError('Başlatma hatası: ' + (err && err.message ? err.message : err));
}
